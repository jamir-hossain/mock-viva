import {
   model,
   models,
   Schema,
   type InferSchemaType,
   type Model,
} from 'mongoose';
import { DIFFICULTIES } from '@/lib/constants';

const planSchema = new Schema(
   {
      sessionId: {
         type: Schema.Types.ObjectId,
         ref: 'Session',
         required: true,
         unique: true,
      },
      questions: [
         {
            _id: false,
            id: { type: String, required: true },
            topic: { type: String, required: true },
            question: { type: String, required: true },
            difficulty: { type: String, enum: DIFFICULTIES, required: true },
            // Never send this field to the browser.
            expectedPoints: [{ type: String }],
            sourceSection: { type: String },
         },
      ],
      // The provider is kept next to the model so the cost of the plan can be priced later.
      llmProvider: { type: String },
      model: { type: String, required: true },
      // Token counts for cost reporting (docs/dev-plan/04-voice-and-ai.md).
      inputTokens: { type: Number },
      outputTokens: { type: Number },
   },
   { timestamps: true },
);

export type PlanDoc = InferSchemaType<typeof planSchema>;
export const Plan: Model<PlanDoc> =
   models.Plan ?? model<PlanDoc>('Plan', planSchema);
