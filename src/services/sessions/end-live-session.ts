import type { Types } from 'mongoose';
import { withTransaction } from '@/lib/db';
import type { EndSessionInput } from '@/lib/validation/sessions';
import { Session } from '@/models/session';
import { User } from '@/models/user';

type LiveSession = {
   _id: Types.ObjectId | string;
   userId: Types.ObjectId | string;
   startedAt?: Date | null;
   expiresAt?: Date | null;
};

// Ends a live session and charges its usage. Returns true only for the caller that actually ended
// it, so evaluation starts once and the usage is added once, even if two requests race.
export async function endLiveSession(
   session: LiveSession,
   reason: EndSessionInput['reason'],
   now = new Date(),
): Promise<boolean> {
   const startedAt = session.startedAt as Date;
   const expiresAt = session.expiresAt as Date;
   // secondsUsed = min(endedAt, expiresAt) - startedAt (CLAUDE.md rule 4), from server times only.
   const endedAt = new Date(Math.min(now.getTime(), expiresAt.getTime()));
   const secondsUsed = Math.max(
      0,
      Math.floor((endedAt.getTime() - startedAt.getTime()) / 1000),
   );

   let ended = false;
   await withTransaction(async (tx) => {
      ended = false; // the callback may be retried
      const result = await Session.updateOne(
         { _id: session._id, userId: session.userId, status: 'live' },
         { status: 'evaluating', endedAt, endReason: reason, secondsUsed },
         { session: tx },
      );

      if (result.modifiedCount !== 1) return; // someone else ended it first: add no usage
      await User.updateOne(
         { _id: session.userId },
         { $inc: { secondsUsedThisPeriod: secondsUsed } },
         { session: tx },
      );
      ended = true;
   });

   return ended;
}
