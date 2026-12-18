import { connectDb } from '@/lib/db';
import { ApiError } from '@/lib/errors';
import { getStorage } from '@/lib/storage';
import type { RecordingUploadInput } from '@/lib/validation/recordings';
import { Recording } from '@/models/recording';
import { getOwnedSession } from '@/services/sessions/get-owned-session';
import { maxRecordingBytes, storageKeyFor } from './limits';

// Rules from docs/dev-plan/03-api-spec.md. One difference: while a recording is still `pending`,
// `failed` or `missing`, a new link is issued for the same file, so a dropped upload can be retried.
export async function createRecordingUpload(
   userId: string,
   sessionId: string,
   input: RecordingUploadInput,
) {
   const session = await getOwnedSession(userId, sessionId);

   if (!session.recordingConsent) {
      throw new ApiError(
         409,
         'INVALID_STATUS',
         'Recording was not agreed for this session',
      );
   }
   if (session.status !== 'evaluating' && session.status !== 'completed') {
      throw new ApiError(
         409,
         'INVALID_STATUS',
         'The call must have ended before the recording is uploaded',
      );
   }
   if (input.sizeBytes > maxRecordingBytes()) {
      throw new ApiError(
         400,
         'FILE_TOO_LARGE',
         `The recording is larger than ${maxRecordingBytes() / 1024 / 1024} MB`,
      );
   }

   await connectDb();
   const existing = await Recording.findOne({ sessionId: session._id, userId });

   if (existing?.status === 'available') {
      throw new ApiError(
         409,
         'INVALID_STATUS',
         'This session already has a recording',
      );
   }

   const storage = getStorage(); // a 503 here, before anything is saved, if R2 is not set up
   const storageKey = storageKeyFor(userId, sessionId, input.mimeType);

   await Recording.updateOne(
      { sessionId: session._id },
      {
         $set: {
            userId,
            storageKey,
            mimeType: input.mimeType,
            sizeBytes: input.sizeBytes,
            status: 'pending',
         },
         $unset: { uploadedAt: 1, durationSec: 1 },
      },
      { upsert: true },
   );

   const { url, expiresAt } = await storage.createUploadUrl({
      key: storageKey,
      contentType: input.mimeType,
   });

   return { uploadUrl: url, expiresAt };
}
