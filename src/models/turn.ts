import {
   model,
   models,
   Schema,
   type InferSchemaType,
   type Model,
} from 'mongoose';
import { SPEAKERS } from '@/lib/constants';

const turnSchema = new Schema(
   {
      sessionId: {
         type: Schema.Types.ObjectId,
         ref: 'Session',
         required: true,
      },
      seq: { type: Number, required: true },
      speaker: { type: String, enum: SPEAKERS, required: true },
      text: { type: String, required: true, maxlength: 4000 },
      startedAtMs: { type: Number, required: true },
      endedAtMs: { type: Number, required: true },
   },
   { timestamps: true },
);
// Unique so a client retrying a batch cannot create duplicate turns.
turnSchema.index({ sessionId: 1, seq: 1 }, { unique: true });

export type TurnDoc = InferSchemaType<typeof turnSchema>;
export const Turn: Model<TurnDoc> =
   models.Turn ?? model<TurnDoc>('Turn', turnSchema);
