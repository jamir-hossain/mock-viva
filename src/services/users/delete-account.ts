import { connectDb, withTransaction } from '@/lib/db';
import type { SessionStatus } from '@/lib/constants';
import { ApiError } from '@/lib/errors';
import type { DeleteMeInput } from '@/lib/validation/auth';
import { Dispute } from '@/models/dispute';
import { Material } from '@/models/material';
import { Plan } from '@/models/plan';
import { Recording } from '@/models/recording';
import { Report } from '@/models/report';
import { Session } from '@/models/session';
import { Turn } from '@/models/turn';
import { TopicProgress } from '@/models/topic-progress';
import { User } from '@/models/user';
import { verifyPassword } from '@/services/auth/password';
import { deleteRecordingFiles } from '@/services/recordings/delete-recording-files';

// Deleting during a call or an evaluation would leave turns or a report written after the delete.
const IN_PROGRESS: SessionStatus[] = ['live', 'evaluating'];

export async function deleteAccount(
   userId: string,
   input: DeleteMeInput,
): Promise<void> {
   await connectDb();
   const user = await User.findById(userId).select('passwordHash role');

   if (!user) throw new ApiError(404, 'NOT_FOUND', 'User not found');

   // A stolen browser session alone must not be enough to erase an account.
   if (!(await verifyPassword(input.password, user.passwordHash))) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Incorrect password', {
         password: 'Incorrect password',
      });
   }

   // Someone has to be left to run the platform and use the admin dashboard.
   if (user.role === 'owner') {
      const otherOwners = await User.countDocuments({
         role: 'owner',
         _id: { $ne: userId },
         isDisabled: false,
      });

      if (otherOwners === 0) {
         throw new ApiError(
            409,
            'INVALID_STATUS',
            'You are the only owner. Make another owner first, then delete this account.',
         );
      }
   }

   const busy = await Session.exists({
      userId,
      status: { $in: IN_PROGRESS },
   });

   if (busy) {
      throw new ApiError(
         409,
         'INVALID_STATUS',
         'Wait until your current call or evaluation has finished',
      );
   }

   // Read before the records are deleted: the files are removed from storage afterwards.
   const sessions = await Session.find({ userId }).select('_id').lean();
   const sessionIds = sessions.map((s) => s._id);
   const recordings = await Recording.find({ userId })
      .select('storageKey')
      .lean();

   // Everything of this account goes together, or nothing does.
   await withTransaction(async (tx) => {
      await Turn.deleteMany(
         { sessionId: { $in: sessionIds } },
         { session: tx },
      );
      await Plan.deleteMany(
         { sessionId: { $in: sessionIds } },
         { session: tx },
      );
      await Dispute.deleteMany({ userId }, { session: tx });
      await Report.deleteMany({ userId }, { session: tx });
      await Recording.deleteMany({ userId }, { session: tx });
      await Session.deleteMany({ userId }, { session: tx });
      await TopicProgress.deleteMany({ userId }, { session: tx });
      await Material.deleteMany({ userId }, { session: tx });
      await User.deleteOne({ _id: userId }, { session: tx });
   });
   // Storage is an external service, so it is called after the transaction, not inside it.
   await deleteRecordingFiles(recordings.map((r) => r.storageKey));
}
