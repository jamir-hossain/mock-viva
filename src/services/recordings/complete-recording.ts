import { connectDb } from '@/lib/db';
import { ApiError } from '@/lib/errors';
import { getStorage } from '@/lib/storage';
import type { RecordingCompleteInput } from '@/lib/validation/recordings';
import { Recording } from '@/models/recording';
import { getOwnedSession } from '@/services/sessions/get-owned-session';
import { maxRecordingBytes } from './limits';

// The browser says the upload is done; we check the file really is in storage, with the size we
// were told, before the recording counts as available.
export async function completeRecording(
   userId: string,
   sessionId: string,
   input: RecordingCompleteInput,
) {
   const session = await getOwnedSession(userId, sessionId);
   await connectDb();

   const recording = await Recording.findOne({
      sessionId: session._id,
      userId,
   });

   if (!recording || recording.status !== 'pending') {
      throw new ApiError(
         409,
         'INVALID_STATUS',
         'There is no recording waiting for its upload to finish',
      );
   }

   const storage = getStorage();
   const stored = await storage.headObject(recording.storageKey);

   if (!stored) {
      // Nothing arrived. It stays pending, so the browser can upload again.
      throw new ApiError(
         409,
         'INVALID_STATUS',
         'The recording file was not uploaded',
      );
   }
   if (
      stored.sizeBytes !== recording.sizeBytes ||
      stored.sizeBytes > maxRecordingBytes()
   ) {
      await storage.deleteObjects([recording.storageKey]);
      await Recording.updateOne(
         { _id: recording._id, status: 'pending' },
         { status: 'failed' },
      );

      throw new ApiError(
         409,
         'INVALID_STATUS',
         'The uploaded file does not match what was announced',
      );
   }

   // The status filter lets only one of two quick "complete" calls win.
   const done = await Recording.updateOne(
      { _id: recording._id, status: 'pending' },
      {
         status: 'available',
         sizeBytes: stored.sizeBytes,
         // The client sends the length; it can never be longer than the call itself.
         durationSec: Math.min(
            Math.round(input.durationSec),
            session.durationSec,
         ),
         uploadedAt: new Date(),
      },
   );

   if (done.modifiedCount !== 1) {
      throw new ApiError(
         409,
         'INVALID_STATUS',
         'The recording was already completed',
      );
   }

   return { status: 'available' as const };
}
