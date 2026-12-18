import { getLlm } from '@/lib/ai/llm';
import { buildPlanPrompt } from '@/lib/ai/prompts/plan';
import { planOutputSchema } from '@/lib/ai/schemas';
import { connectDb, withTransaction } from '@/lib/db';
import { personaFor } from '@/lib/personas';
import { llmRatesFor } from '@/services/costs/pricing';
import { llmCostUsd, mergeCost } from '@/services/costs/session-cost';
import { ApiError } from '@/lib/errors';
import type { CreateSessionInput } from '@/lib/validation/sessions';
import { Material } from '@/models/material';
import { Plan } from '@/models/plan';
import { Session } from '@/models/session';
import { getReviewTopics } from '@/services/progress/get-review-topics';
import { assertMinutesFor } from '@/services/usage/assert-minutes-for';

const MAX_SESSIONS_PER_HOUR = 10;
const HOUR_MS = 60 * 60 * 1000;
// Keeps plan generation fast and cheap (docs/dev-plan/04-voice-and-ai.md).
const MAX_TOTAL_CHARS = 300_000;

export async function createSession(userId: string, input: CreateSessionInput) {
   await connectDb();
   await assertUnderCreateLimit(userId);
   await assertMinutesFor(userId, input.durationSec);
   const materials = await loadOwnedMaterials(userId, input.materialIds);

   const session = await Session.create({
      userId,
      materialIds: input.materialIds,
      mode: input.mode,
      language: input.language,
      persona: input.persona,
      durationSec: input.durationSec,
      recordingConsent: input.recordingConsent,
      status: 'planning',
   });

   // Weak or long unpracticed topics from earlier sessions on these materials. A failure here must not
   // block the session: the plan is just made without the extra priority.
   const reviewTopics = await getReviewTopics(userId, input.materialIds)
      .then((rows) => rows.map((r) => r.topic))
      .catch(() => []);

   // The AI call is slow and external, so it stays outside any transaction.
   const plan = await generatePlanOrFail(
      session._id.toString(),
      input,
      materials,
      reviewTopics,
   );

   // Plan and status change together, or a "ready" session could exist without a plan.
   await withTransaction(async (tx) => {
      await Plan.create(
         [{ sessionId: session._id, questions: plan.questions, ...plan.meta }],
         { session: tx },
      );
      const updated = await Session.updateOne(
         { _id: session._id, userId, status: 'planning' },
         // The plan's cost is stored with the session as soon as the plan exists.
         {
            status: 'ready',
            cost: mergeCost(undefined, { plan: plan.costUsd }),
         },
         { session: tx },
      );

      if (updated.modifiedCount !== 1) {
         throw new ApiError(
            409,
            'INVALID_STATUS',
            'Session is no longer being planned',
         );
      }
   });

   return {
      id: session._id.toString(),
      status: 'ready' as const,
      questionCount: plan.questions.length,
   };
}

async function assertUnderCreateLimit(userId: string) {
   const recent = await Session.countDocuments({
      userId,
      createdAt: { $gte: new Date(Date.now() - HOUR_MS) },
   });

   if (recent >= MAX_SESSIONS_PER_HOUR) {
      throw new ApiError(
         429,
         'RATE_LIMITED',
         'Too many sessions created. Try again in a while.',
      );
   }
}

async function loadOwnedMaterials(userId: string, materialIds: string[]) {
   const materials = await Material.find({ _id: { $in: materialIds }, userId });

   // A missing or someone else's material looks the same: not found.
   if (materials.length !== materialIds.length) {
      throw new ApiError(404, 'NOT_FOUND', 'Material not found');
   }

   const totalChars = materials.reduce((sum, m) => sum + m.charCount, 0);

   if (totalChars > MAX_TOTAL_CHARS) {
      throw new ApiError(
         400,
         'VALIDATION_ERROR',
         'The chosen materials are too long together (300,000 characters at most)',
         { materialIds: 'Too much text' },
      );
   }

   return materials;
}

async function generatePlanOrFail(
   sessionId: string,
   input: CreateSessionInput,
   materials: Awaited<ReturnType<typeof loadOwnedMaterials>>,
   reviewTopics: string[],
) {
   try {
      const llm = getLlm();
      const { system, prompt } = buildPlanPrompt({
         mode: input.mode,
         language: input.language,
         durationSec: input.durationSec,
         persona: personaFor(input.persona).phrase,
         reviewTopics,
         materials: materials.map((m) => ({
            title: m.title,
            kind: m.kind,
            sections: m.sections.map((s) => ({
               heading: s.heading,
               text: s.text,
            })),
         })),
      });
      const { data, usage } = await llm.generateJson({
         system,
         prompt,
         schema: planOutputSchema,
      });

      return {
         // Ids are assigned here, in order, instead of trusting the model's numbering.
         questions: data.questions.map((q, i) => ({ ...q, id: `q${i + 1}` })),
         meta: {
            llmProvider: llm.name,
            model: llm.model,
            inputTokens: usage.inputTokens,
            outputTokens: usage.outputTokens,
         },
         // What this plan cost; null if the model has no known price.
         costUsd: llmCostUsd(llmRatesFor(llm.name, llm.model), usage),
      };
   } catch (err) {
      // Keep the failed session so the student can see it in their history.
      await Session.updateOne(
         { _id: sessionId, status: 'planning' },
         {
            status: 'failed',
            errorMessage: 'Question plan could not be generated',
         },
      );

      throw err;
   }
}
