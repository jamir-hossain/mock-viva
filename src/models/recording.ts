import {
   model,
   models,
   Schema,
   type InferSchemaType,
   type Model,
} from 'mongoose';
import { RECORDING_STATUSES } from '@/lib/constants';

// Describes the audio file only; the file itself lives in private Cloudflare R2.
const recordingSchema = new Schema(
   {
      sessionId: {
         type: Schema.Types.ObjectId,
         ref: 'Session',
         required: true,
         unique: true,
      },
      userId: {
         type: Schema.Types.ObjectId,
         ref: 'User',
         required: true,
         index: true,
      },
      storageKey: { type: String, required: true },
      mimeType: {
         type: String,
         enum: ['audio/webm', 'audio/mp4'],
         required: true,
      },
      sizeBytes: { type: Number },
      durationSec: { type: Number },
      status: { type: String, enum: RECORDING_STATUSES, default: 'pending' },
      uploadedAt: { type: Date },
   },
   { timestamps: true },
);

export type RecordingDoc = InferSchemaType<typeof recordingSchema>;
export const Recording: Model<RecordingDoc> =
   models.Recording ?? model<RecordingDoc>('Recording', recordingSchema);
