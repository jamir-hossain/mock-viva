import {
   model,
   models,
   Schema,
   type InferSchemaType,
   type Model,
} from 'mongoose';
import { DISPUTE_STATUSES } from '@/lib/constants';

// A student's challenge of one question score (optional feature "Score Dispute Button").
const disputeSchema = new Schema(
   {
      reportId: {
         type: Schema.Types.ObjectId,
         ref: 'Report',
         required: true,
      },
      // Kept so the dispute is removed together with its session.
      sessionId: {
         type: Schema.Types.ObjectId,
         ref: 'Session',
         required: true,
         index: true,
      },
      userId: {
         type: Schema.Types.ObjectId,
         ref: 'User',
         required: true,
         index: true,
      },
      questionId: { type: String, required: true },
      comment: { type: String, required: true, maxlength: 500 },
      status: { type: String, enum: DISPUTE_STATUSES, default: 'open' },
   },
   { timestamps: true },
);
// One challenge per question: flagging the same score again changes nothing for the admin.
disputeSchema.index({ reportId: 1, questionId: 1 }, { unique: true });
// The admin list, newest first, filtered by status.
disputeSchema.index({ status: 1, _id: -1 });

export type DisputeDoc = InferSchemaType<typeof disputeSchema>;
export const Dispute: Model<DisputeDoc> =
   models.Dispute ?? model<DisputeDoc>('Dispute', disputeSchema);
