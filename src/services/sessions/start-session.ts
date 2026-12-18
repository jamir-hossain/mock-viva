import { buildExaminerInstructions } from '@/lib/ai/prompts/examiner';
import { connectDb } from '@/lib/db';
import { ApiError } from '@/lib/errors';
import { getVoiceProvider } from '@/lib/voice';
import { Plan } from '@/models/plan';
import { Session } from '@/models/session';
import { assertMinutesFor } from '@/services/usage/assert-minutes-for';
import { getOwnedSession } from './get-owned-session';
import { assertTransition } from './status';

export async function startSession(userId: string, sessionId: string) {
   const session = await getOwnedSession(userId, sessionId);
   assertTransition(session.status, 'live');
   await assertMinutesFor(userId, session.durationSec);

   await connectDb();
   const plan = await Plan.findOne({ sessionId: session._id });

   if (!plan)
      throw new ApiError(
         409,
         'INVALID_STATUS',
         'This session has no question plan',
      );

   // The server decides the times (CLAUDE.md rule 4); the browser countdown only displays them.
   const startedAt = new Date();
   const expiresAt = new Date(startedAt.getTime() + session.durationSec * 1000);

   const voice = getVoiceProvider();
   const instructions = buildExaminerInstructions(session, plan.questions, {
      includeExpectedPoints: voice.keepsInstructionsOnServer,
   });
   // Slow and external, so it happens before the database update, not inside it.
   const { token, connectOptions } = await voice.createClientToken({
      sessionId,
      language: session.language,
      instructions,
      expiresAt,
   });

   // Only one request can win: the status filter makes a second start get a 409.
   const started = await Session.updateOne(
      { _id: session._id, userId, status: 'ready' },
      {
         status: 'live',
         startedAt,
         expiresAt,
         voiceProvider: voice.name,
         voiceModel: voice.model,
      },
   );

   if (started.modifiedCount !== 1) {
      throw new ApiError(409, 'INVALID_STATUS', 'Session cannot be started');
   }

   return { provider: voice.name, token, connectOptions, startedAt, expiresAt };
}
