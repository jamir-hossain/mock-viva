import {
   model,
   models,
   Schema,
   type InferSchemaType,
   type Model,
} from 'mongoose';

// How well a student knows one topic of one material (optional feature: weak-topic review).
// Scores are 0 to 10, as on the report.
const topicProgressSchema = new Schema(
   {
      userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
      materialId: {
         type: Schema.Types.ObjectId,
         ref: 'Material',
         required: true,
      },
      topic: { type: String, required: true, maxlength: 200 },
      // The last three session scores for this topic; rollingScore is their average.
      recentScores: [{ type: Number }],
      rollingScore: { type: Number, required: true },
      lastPracticedAt: { type: Date, required: true },
   },
   { timestamps: true },
);
topicProgressSchema.index(
   { userId: 1, materialId: 1, topic: 1 },
   { unique: true },
);
topicProgressSchema.index({ materialId: 1 });

export type TopicProgressDoc = InferSchemaType<typeof topicProgressSchema>;
export const TopicProgress: Model<TopicProgressDoc> =
   models.TopicProgress ??
   model<TopicProgressDoc>('TopicProgress', topicProgressSchema);
