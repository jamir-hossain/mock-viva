import { getLlm } from '@/lib/ai/llm';
import { buildEvaluationPrompt } from '@/lib/ai/prompts/evaluation';
import {
   evaluationOutputSchema,
   type EvaluationOutput,
} from '@/lib/ai/schemas';
import { connectDb, withTransaction } from '@/lib/db';
import { calculateSpeakingMetrics } from '@/lib/speaking';
import { withoutUnclearTurns } from '@/lib/transcript-quality';
import { Material } from '@/models/material';
import { Plan } from '@/models/plan';
import { Report } from '@/models/report';
import { Session } from '@/models/session';
import { Turn } from '@/models/turn';
import { llmRatesFor } from '@/services/costs/pricing';
import {
   llmCostUsd,
   mergeCost,
   voiceCostForSession,
} from '@/services/costs/session-cost';
import { updateTopicProgress } from '@/services/progress/update-topic-progress';
import { calculateOverallScore } from './calculate-score';

type PlanQuestion = {
   id: string;
   topic: string;
   question: string;
   expectedPoints: string[];
   sourceSection?: string | null;
};

// The model sometimes gives a high score while listing only some of the expected points as covered (a
// real call: "covered 1 of 2" scored 8, and "covered nothing" scored 6 and 7). A score cannot be higher
// than the share of covered points justifies, plus a little room for the quality of the answer.
const SCORE_SLACK = 2;

export function maxScoreFor(covered: number, missed: number): number {
   const total = covered + missed;

   if (total === 0) return 10; // no points to compare with: nothing to enforce

   return Math.min(10, Math.round((covered / total) * 10) + SCORE_SLACK);
}

// Scores a call that has ended (status `evaluating`) and saves the report. It never throws: it runs
// in the background after the response, so a failure marks the session `failed` and the student
// can press "Retry evaluation".
export async function evaluateSession(sessionId: string): Promise<void> {
   try {
      await connectDb();
      const session = await Session.findOne({
         _id: sessionId,
         status: 'evaluating',
      });

      if (!session) return; // already handled, or not ready for evaluation

      const plan = await Plan.findOne({ sessionId: session._id });

      if (!plan) throw new Error('Session has no plan');
      const allTurns = await Turn.find({ sessionId: session._id }).sort({
         seq: 1,
      });
      // Mis-transcribed fragments are not the student's words: they are neither scored nor measured.
      const turns = withoutUnclearTurns(allTurns, session.language);
      const questions: PlanQuestion[] = plan.questions;

      const hasAnswers = turns.some((t) => t.speaker === 'student');
      const evaluated = hasAnswers
         ? await askModel(session, questions, turns)
         : noAnswersResult(questions);

      const questionResults = normalizeResults(evaluated.output, questions);
      const overallScore = calculateOverallScore(questionResults);
      // From the transcript and its timing, not from the AI, so it never changes the score.
      const speakingMetrics = calculateSpeakingMetrics(turns) ?? undefined;

      // What this conversation cost, now that the call and the scoring are both over. The plan's part was
      // stored when the session was created; the voice and the scoring are added here.
      // Either the AI call's details or just { model: "none" } when no call was made.
      const meta: {
         llmProvider?: string;
         model: string;
         inputTokens?: number;
         outputTokens?: number;
      } = evaluated.meta;
      const cost = mergeCost(session.cost, {
         voice: voiceCostForSession(
            session,
            allTurns.filter((t) => t.speaker === 'examiner').map((t) => t.text),
         ),
         evaluation: meta.llmProvider
            ? llmCostUsd(llmRatesFor(meta.llmProvider, meta.model), {
                 inputTokens: meta.inputTokens ?? 0,
                 outputTokens: meta.outputTokens ?? 0,
              })
            : 0, // no AI call was made (the student never answered)
      });

      // The report and the status change are saved together.
      await withTransaction(async (tx) => {
         await Report.create(
            [
               {
                  sessionId: session._id,
                  userId: session.userId,
                  overallScore,
                  summary: evaluated.output.summary,
                  strengths: evaluated.output.strengths,
                  improvements: evaluated.output.improvements,
                  questionResults,
                  speakingMetrics,
                  ...evaluated.meta,
               },
            ],
            { session: tx },
         );
         const done = await Session.updateOne(
            { _id: session._id, status: 'evaluating' },
            { status: 'completed', cost },
            { session: tx },
         );

         // For example the cleanup already marked it failed: save nothing.
         if (done.modifiedCount !== 1)
            throw new Error('Session is no longer evaluating');
         // Topic scores for the weak-topic review and the progress charts.
         await updateTopicProgress(
            {
               userId: session.userId,
               materialIds: session.materialIds,
               questions,
               results: questionResults,
            },
            tx,
         );
      });
   } catch (err) {
      // Log the reason on the server only; the transcript and material are never logged.
      console.error(
         '[evaluation] failed for session',
         sessionId,
         (err as Error).message,
      );
      // The voice was paid for even though scoring failed, so its cost is stored now. A retry adds the
      // scoring part later; setting the voice part again then replaces it, never adds it twice.
      const cost = await voiceCostAfterFailure(sessionId).catch(
         () => undefined,
      );
      await Session.updateOne(
         { _id: sessionId, status: 'evaluating' },
         {
            status: 'failed',
            errorMessage: 'Evaluation failed',
            ...(cost && { cost }),
         },
      ).catch(() => {});
   }
}

async function voiceCostAfterFailure(sessionId: string) {
   const session = await Session.findById(sessionId);

   if (!session) return undefined;
   const examiner = await Turn.find({ sessionId, speaker: 'examiner' })
      .select('text')
      .lean();

   return mergeCost(session.cost, {
      voice: voiceCostForSession(
         session,
         examiner.map((t) => t.text),
      ),
   });
}

async function askModel(
   session: InstanceType<typeof Session>,
   questions: PlanQuestion[],
   turns: { seq: number; speaker: 'examiner' | 'student'; text: string }[],
) {
   const materials = await Material.find({
      _id: { $in: session.materialIds },
      userId: session.userId,
   });
   const { system, prompt } = buildEvaluationPrompt({
      mode: session.mode,
      language: session.language,
      questions: toPromptQuestions(questions),
      turns,
      materials: materials.map((m) => ({
         title: m.title,
         sections: m.sections.map((s) => ({
            heading: s.heading,
            text: s.text,
         })),
      })),
   });
   const llm = getLlm();
   const { data, usage } = await llm.generateJson({
      system,
      prompt,
      schema: evaluationOutputSchema,
   });

   return {
      output: data,
      meta: {
         llmProvider: llm.name,
         model: llm.model,
         inputTokens: usage.inputTokens,
         outputTokens: usage.outputTokens,
      },
   };
}

// The student never spoke (for example the call dropped at once): nothing to judge, so no AI call.
function noAnswersResult(questions: PlanQuestion[]) {
   const output: EvaluationOutput = {
      summary:
         'No answers were recorded in this session, so it could not be scored.',
      strengths: [],
      improvements: ["Try again and answer the examiner's questions aloud."],
      questionResults: questions.map((q) => ({
         questionId: q.id,
         asked: false,
         score: 0,
         coveredPoints: [],
         missedPoints: [],
         feedback: '',
      })),
   };

   return { output, meta: { model: 'none' } };
}

// Keeps one result per planned question, in plan order. Unknown ids from the model are dropped, and
// a question that was not asked carries no score or feedback.
function normalizeResults(output: EvaluationOutput, questions: PlanQuestion[]) {
   const byId = new Map(output.questionResults.map((r) => [r.questionId, r]));

   return questions.map((q) => {
      const result = byId.get(q.id);

      if (!result || !result.asked) {
         return {
            questionId: q.id,
            asked: false,
            score: 0,
            coveredPoints: [],
            missedPoints: [],
            feedback: '',
         };
      }
      const score = Math.min(
         result.score,
         maxScoreFor(result.coveredPoints.length, result.missedPoints.length),
      );

      return { ...result, score };
   });
}

// Fields are copied one by one on purpose. Plan questions from the database are Mongoose
// subdocuments, and spreading one (`{ ...q }`) drops expectedPoints: that broke the first real
// evaluation, which the tests with plain objects could not catch.
export function toPromptQuestions(questions: PlanQuestion[]) {
   return questions.map((q) => ({
      id: q.id,
      topic: q.topic,
      question: q.question,
      expectedPoints: [...q.expectedPoints],
      sourceSection: q.sourceSection ?? undefined,
   }));
}
