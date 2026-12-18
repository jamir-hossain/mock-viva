import { ApiError } from '@/lib/errors';
import type { EndSessionInput } from '@/lib/validation/sessions';
import { scheduleEvaluation } from '@/services/evaluation/schedule-evaluation';
import { endLiveSession } from './end-live-session';
import { getOwnedSession } from './get-owned-session';

const ALREADY_ENDED = ['evaluating', 'completed', 'failed'];

export async function endSession(
   userId: string,
   sessionId: string,
   { reason }: EndSessionInput,
) {
   const session = await getOwnedSession(userId, sessionId);

   if (session.status === 'live') {
      // Only the request that really ended the call starts the evaluation.
      if (await endLiveSession(session, reason))
         scheduleEvaluation([sessionId]);

      return { status: 'evaluating' as const };
   }
   // Calling /end twice is safe: the second call just reports where the session is.
   if (ALREADY_ENDED.includes(session.status)) {
      return { status: session.status };
   }

   throw new ApiError(409, 'INVALID_STATUS', 'This session is not live');
}
