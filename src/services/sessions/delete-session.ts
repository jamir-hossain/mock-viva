import { withTransaction } from '@/lib/db';
import { ApiError } from '@/lib/errors';
import { Dispute } from '@/models/dispute';
import { Plan } from '@/models/plan';
import { Recording } from '@/models/recording';
import { deleteRecordingFiles } from '@/services/recordings/delete-recording-files';
import { Report } from '@/models/report';
import { Session } from '@/models/session';
import { Turn } from '@/models/turn';
import { getOwnedSession } from './get-owned-session';

const IN_PROGRESS = ['live', 'evaluating'];

export async function deleteSession(
   userId: string,
   sessionId: string,
): Promise<void> {
   const session = await getOwnedSession(userId, sessionId);

   // Deleting mid-call or mid-evaluation would leave a report or turns written after the delete.
   if (IN_PROGRESS.includes(session.status)) {
      throw new ApiError(
         409,
         'INVALID_STATUS',
         'Wait until the session has finished',
      );
   }

   // Read before the records are deleted: the files are removed from storage afterwards.
   const recordings = await Recording.find({ sessionId: session._id })
      .select('storageKey')
      .lean();

   // All related documents go together, or none do.
   await withTransaction(async (tx) => {
      await Turn.deleteMany({ sessionId: session._id }, { session: tx });
      await Dispute.deleteMany({ sessionId: session._id }, { session: tx });
      await Report.deleteMany({ sessionId: session._id }, { session: tx });
      await Plan.deleteMany({ sessionId: session._id }, { session: tx });
      await Recording.deleteMany({ sessionId: session._id }, { session: tx });
      const result = await Session.deleteOne(
         { _id: session._id, userId, status: session.status },
         { session: tx },
      );

      // The status changed since we looked (for example it went live): undo everything.
      if (result.deletedCount !== 1) {
         throw new ApiError(
            409,
            'INVALID_STATUS',
            'Session changed, try again',
         );
      }
   });
   // Storage is an external service, so it is called after the transaction, not inside it.
   await deleteRecordingFiles(recordings.map((r) => r.storageKey));
}
