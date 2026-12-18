import { connectDb } from '@/lib/db';
import { ApiError } from '@/lib/errors';
import { assertObjectId } from '@/lib/object-id';
import { Session } from '@/models/session';

// Ownership is part of the query, so someone else's session is simply "not found".
export async function getOwnedSession(userId: string, sessionId: string) {
   assertObjectId(sessionId, 'Session');
   await connectDb();
   const session = await Session.findOne({ _id: sessionId, userId });

   if (!session) throw new ApiError(404, 'NOT_FOUND', 'Session not found');

   return session;
}
