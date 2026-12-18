import { z } from 'zod';
import { RECORDING_MIME_TYPES } from '@/services/recordings/limits';

export const recordingUploadSchema = z.object({
   mimeType: z.enum(RECORDING_MIME_TYPES),
   sizeBytes: z.number().int().min(1),
});
export type RecordingUploadInput = z.infer<typeof recordingUploadSchema>;

export const recordingCompleteSchema = z.object({
   durationSec: z
      .number()
      .min(0)
      .max(60 * 60),
});
export type RecordingCompleteInput = z.infer<typeof recordingCompleteSchema>;
