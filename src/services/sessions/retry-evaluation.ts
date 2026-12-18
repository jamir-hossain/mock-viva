import { ApiError } from '@/lib/errors';
import { Session } from '@/models/session';
import { scheduleEvaluation } from '@/services/evaluation/schedule-evaluation';
import { getOwnedSession } from './get-owned-session';
import { assertTransition } from './status';

// "Retry evaluation" for a call that ended but could not be scored.
export async function retryEvaluation(userId: string, sessionId: string) {
   const session = await getOwnedSession(userId, sessionId);
   assertTransition(session.status, 'evaluating');
   // A session that failed while planning never had a call, so there is nothing to evaluate.
   if (!session.endedAt) {
      throw new ApiError(
         409,
         'INVALID_STATUS',
         'This session never had a call to evaluate',
      );
   }

   // The filter lets only one of two quick clicks through.
   const result = await Session.updateOne(
      { _id: session._id, userId, status: 'failed', endedAt: { $ne: null } },
      { status: 'evaluating', $unset: { errorMessage: 1 } },
   );

   if (result.modifiedCount !== 1) {
      throw new ApiError(
         409,
         'INVALID_STATUS',
         'Evaluation cannot be retried now',
      );
   }

   scheduleEvaluation([sessionId]);

   return { status: 'evaluating' as const };
}
