import { ApiError } from '@/lib/errors';
import { Session } from '@/models/session';
import { getOwnedSession } from './get-owned-session';
import { assertTransition } from './status';

export async function cancelSession(
   userId: string,
   sessionId: string,
): Promise<void> {
   const session = await getOwnedSession(userId, sessionId);
   assertTransition(session.status, 'cancelled');

   // The status filter makes this safe if the session was started a moment ago.
   const result = await Session.updateOne(
      { _id: session._id, userId, status: session.status },
      { status: 'cancelled' },
   );

   if (result.modifiedCount !== 1) {
      throw new ApiError(
         409,
         'INVALID_STATUS',
         'Session cannot be cancelled now',
      );
   }
}
