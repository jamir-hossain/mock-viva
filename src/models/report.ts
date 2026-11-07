import {
  model,
  models,
  Schema,
  type InferSchemaType,
  type Model,
} from "mongoose";

const reportSchema = new Schema(
  {
    sessionId: {
      type: Schema.Types.ObjectId,
      ref: "Session",
      required: true,
      unique: true,
    },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    overallScore: { type: Number, required: true, min: 0, max: 100 },
    summary: { type: String, required: true },
    strengths: [{ type: String }],
    improvements: [{ type: String }],
    questionResults: [
      {
        _id: false,
        questionId: { type: String, required: true },
        asked: { type: Boolean, required: true },
        score: { type: Number, min: 0, max: 10, required: true },
        coveredPoints: [{ type: String }],
        missedPoints: [{ type: String }],
        feedback: { type: String, default: "" },
      },
    ],
    // Optional feature; left unset until it is built.
    speakingMetrics: {
      type: new Schema(
        {
          wordsPerMinute: Number,
          fillerWordCount: Number,
          longPauseCount: Number,
        },
        { _id: false },
      ),
    },
    model: { type: String, required: true },
  },
  { timestamps: true },
);
reportSchema.index({ userId: 1, createdAt: -1 });

export type ReportDoc = InferSchemaType<typeof reportSchema>;
export const Report: Model<ReportDoc> =
  models.Report ?? model<ReportDoc>("Report", reportSchema);
