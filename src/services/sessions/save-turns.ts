import { ApiError } from '@/lib/errors';
import type { SaveTurnsInput } from '@/lib/validation/sessions';
import { Turn } from '@/models/turn';
import { getOwnedSession } from './get-owned-session';

// A late batch is accepted for this long after the session's end time (docs/dev-plan/03-api-spec.md).
const LATE_BATCH_MS = 60 * 1000;

export async function saveTurns(
   userId: string,
   sessionId: string,
   input: SaveTurnsInput,
) {
   const session = await getOwnedSession(userId, sessionId);

   const isCallStatus =
      session.status === 'live' || session.status === 'evaluating';
   const withinWindow =
      session.expiresAt &&
      Date.now() <= session.expiresAt.getTime() + LATE_BATCH_MS;

   if (!isCallStatus || !withinWindow) {
      throw new ApiError(
         409,
         'INVALID_STATUS',
         'This session is not accepting transcript turns',
      );
   }

   // Upsert on (sessionId, seq): a retried batch inserts nothing the second time.
   const result = await Turn.bulkWrite(
      input.turns.map((turn) => ({
         updateOne: {
            filter: { sessionId: session._id, seq: turn.seq },
            update: { $setOnInsert: { ...turn, sessionId: session._id } },
            upsert: true,
         },
      })),
      { ordered: false },
   );

   return { saved: result.upsertedCount };
}
