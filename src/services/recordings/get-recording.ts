import { connectDb } from '@/lib/db';
import { ApiError } from '@/lib/errors';
import { getStorage } from '@/lib/storage';
import { Recording } from '@/models/recording';
import { getOwnedSession } from '@/services/sessions/get-owned-session';

// A short-lived link to play the audio, issued only to the owner, only once the file is confirmed.
export async function getRecording(userId: string, sessionId: string) {
   const session = await getOwnedSession(userId, sessionId);
   await connectDb();

   const recording = await Recording.findOne({
      sessionId: session._id,
      userId,
      status: 'available',
   });

   if (!recording) throw new ApiError(404, 'NOT_FOUND', 'Recording not found');

   const { url, expiresAt } = await getStorage().createPlaybackUrl({
      key: recording.storageKey,
      contentType: recording.mimeType,
   });

   return {
      url,
      expiresAt,
      mimeType: recording.mimeType,
      durationSec: recording.durationSec ?? null,
   };
}
