import { ApiError } from '@/lib/errors';
import { isUnclearTranscript } from '@/lib/transcript-quality';
import { Dispute } from '@/models/dispute';
import { Plan } from '@/models/plan';
import { Recording } from '@/models/recording';
import { Report } from '@/models/report';
import { Turn } from '@/models/turn';
import { scheduleEvaluation } from '@/services/evaluation/schedule-evaluation';
import { cleanupSessions } from './cleanup-sessions';
import { getOwnedSession } from './get-owned-session';

export type ReportResult =
   | { ready: false; status: 'evaluating' }
   | { ready: true; report: ReturnType<typeof toReportDto> };

// `completed` -> the report. `evaluating` -> not ready yet (the client polls). Anything else is a 409
// whose `fields.status` tells the client what happened (for example `failed` -> offer a retry).
export async function getReport(
   userId: string,
   sessionId: string,
): Promise<ReportResult> {
   // Closes a stuck evaluation first, so polling eventually shows `failed` instead of waiting forever.
   scheduleEvaluation(await cleanupSessions(userId));
   const session = await getOwnedSession(userId, sessionId);

   if (session.status === 'evaluating')
      return { ready: false, status: 'evaluating' };
   if (session.status !== 'completed') {
      throw new ApiError(
         409,
         'INVALID_STATUS',
         `This session has no report (status: ${session.status})`,
         {
            status: session.status,
         },
      );
   }

   const report = await Report.findOne({ sessionId: session._id, userId });

   if (!report) throw new ApiError(404, 'NOT_FOUND', 'Report not found');

   // Question text comes from the plan, but never the expected points (CLAUDE.md rule 5).
   const plan = await Plan.findOne({ sessionId: session._id })
      .select(
         'questions.id questions.topic questions.question questions.difficulty',
      )
      .lean();
   const questionById = new Map((plan?.questions ?? []).map((q) => [q.id, q]));
   // So the page asks for the audio only when there is some, instead of causing a 404 for every report.
   const recording = await Recording.findOne({
      sessionId: session._id,
      userId,
      status: 'available',
   })
      .select('_id')
      .lean();
   // The session was found through the owner above, so its turns belong to the owner too.
   const turns = await Turn.find({ sessionId: session._id })
      .sort({ seq: 1 })
      .select('seq speaker text startedAtMs endedAtMs')
      .lean();
   // Which questions this student already flagged, so the page does not offer the button again.
   const disputes = await Dispute.find({ reportId: report._id, userId })
      .select('questionId')
      .lean();

   return {
      ready: true,
      report: toReportDto(
         report,
         questionById,
         Boolean(recording),
         turns,
         disputes.map((d) => d.questionId),
         session.language,
      ),
   };
}

type ReportLike = {
   _id: { toString(): string };
   sessionId: { toString(): string };
   overallScore: number;
   summary: string;
   strengths: string[];
   improvements: string[];
   questionResults: {
      questionId: string;
      asked: boolean;
      score: number;
      coveredPoints: string[];
      missedPoints: string[];
      feedback: string;
   }[];
   speakingMetrics?: {
      wordsPerMinute?: number | null;
      fillerWordCount?: number | null;
      longPauseCount?: number | null;
   } | null;
   createdAt?: Date;
};

function toReportDto(
   report: ReportLike,
   questions: Map<
      string,
      { topic: string; question: string; difficulty: string }
   >,
   recordingAvailable: boolean,
   turns: {
      seq: number;
      speaker: string;
      text: string;
      startedAtMs: number;
      endedAtMs: number;
   }[] = [],
   disputedQuestionIds: string[] = [],
   language: 'en' | 'bn' = 'en',
) {
   return {
      id: report._id.toString(),
      sessionId: report.sessionId.toString(),
      disputedQuestionIds,
      overallScore: report.overallScore,
      summary: report.summary,
      strengths: report.strengths,
      improvements: report.improvements,
      questionResults: report.questionResults.map((r) => ({
         questionId: r.questionId,
         topic: questions.get(r.questionId)?.topic ?? null,
         question: questions.get(r.questionId)?.question ?? null,
         difficulty: questions.get(r.questionId)?.difficulty ?? null,
         asked: r.asked,
         score: r.score,
         coveredPoints: r.coveredPoints,
         missedPoints: r.missedPoints,
         feedback: r.feedback,
      })),
      // Older reports, and calls without any answer, have none.
      speakingMetrics: report.speakingMetrics
         ? {
              wordsPerMinute: report.speakingMetrics.wordsPerMinute ?? null,
              fillerWordCount: report.speakingMetrics.fillerWordCount ?? 0,
              // null means "not measured" and must not turn into a believable 0.
              longPauseCount: report.speakingMetrics.longPauseCount ?? null,
           }
         : null,
      transcript: turns.map((t) => ({
         seq: t.seq,
         speaker: t.speaker as 'examiner' | 'student',
         text: t.text,
         startedAtMs: t.startedAtMs,
         endedAtMs: t.endedAtMs,
         // Speech-to-text noise (a cough heard as a Hindi word): shown as unclear, not as the student's words.
         unclear:
            t.speaker === 'student' && isUnclearTranscript(t.text, language),
      })),
      recordingAvailable,
      createdAt: report.createdAt ?? null,
   };
}
