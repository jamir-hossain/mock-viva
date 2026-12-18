import { connectDb } from '@/lib/db';
import { Recording } from '@/models/recording';
import { deleteRecordingFiles } from '@/services/recordings/delete-recording-files';
import { Session } from '@/models/session';
import { endLiveSession } from './end-live-session';

const MINUTE = 60 * 1000;
const LIVE_GRACE_MS = 2 * MINUTE;
const ABANDONED_MS = 24 * 60 * MINUTE;
const EVALUATION_TIMEOUT_MS = 5 * MINUTE;

// Lazy cleanup, run at the start of the session read routes (no cron needed):
// - live sessions 2 minutes past their end time are ended as `disconnected`
// - planning/ready sessions older than 24 hours are closed
// - sessions stuck in `evaluating` for more than 5 minutes are marked failed (the student can retry)
// Only the user's own sessions are touched. Returns the ids that now need evaluation.
export async function cleanupSessions(
   userId: string,
   now = new Date(),
): Promise<string[]> {
   await connectDb();

   const expired = await Session.find({
      userId,
      status: 'live',
      expiresAt: { $lt: new Date(now.getTime() - LIVE_GRACE_MS) },
   });
   const toEvaluate: string[] = [];
   for (const session of expired) {
      if (await endLiveSession(session, 'disconnected', now))
         toEvaluate.push(session._id.toString());
   }

   const abandoned = { $lt: new Date(now.getTime() - ABANDONED_MS) };
   // `planning` cannot become `cancelled` in the status rules, so a stuck plan is marked failed.
   await Session.updateMany(
      { userId, status: 'planning', createdAt: abandoned },
      { status: 'failed', errorMessage: 'Question plan timed out' },
   );
   await Session.updateMany(
      { userId, status: 'ready', createdAt: abandoned },
      { status: 'cancelled' },
   );
   await Session.updateMany(
      {
         userId,
         status: 'evaluating',
         // updatedAt, not endedAt: a call ended by this cleanup has an endedAt far in the past,
         // but its evaluation only starts now.
         updatedAt: { $lt: new Date(now.getTime() - EVALUATION_TIMEOUT_MS) },
      },
      { status: 'failed', errorMessage: 'Evaluation timed out' },
   );

   // An upload link was issued but /complete never came. A file may still have been uploaded (the link
   // cannot limit its size), so it is removed before the record is marked missing.
   const stale = { userId, status: 'pending' as const, createdAt: abandoned };
   const staleRecordings = await Recording.find(stale)
      .select('storageKey')
      .lean();

   if (staleRecordings.length > 0) {
      await deleteRecordingFiles(staleRecordings.map((r) => r.storageKey));
      await Recording.updateMany(stale, { status: 'missing' });
   }

   return toEvaluate;
}
