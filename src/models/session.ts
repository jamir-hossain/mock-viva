import {
  model,
  models,
  Schema,
  type InferSchemaType,
  type Model,
} from "mongoose";
import {
  DURATIONS_SEC,
  END_REASONS,
  LANGUAGES,
  MODES,
  SESSION_STATUSES,
} from "@/lib/constants";

const sessionSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    materialIds: [{ type: Schema.Types.ObjectId, ref: "Material" }],
    mode: { type: String, enum: MODES, required: true },
    language: { type: String, enum: LANGUAGES, required: true },
    persona: { type: String, default: "friendly_examiner" },
    durationSec: { type: Number, enum: DURATIONS_SEC, required: true },
    recordingConsent: { type: Boolean, default: false },
    status: { type: String, enum: SESSION_STATUSES, default: "planning" },
    voiceProvider: { type: String },
    voiceModel: { type: String },
    startedAt: { type: Date },
    expiresAt: { type: Date },
    endedAt: { type: Date },
    endReason: { type: String, enum: END_REASONS },
    secondsUsed: { type: Number },
    errorMessage: { type: String },
  },
  { timestamps: true },
);
sessionSchema.index({ userId: 1, createdAt: -1 });
sessionSchema.index({ userId: 1, status: 1 });
// Used by the cleanup of expired live sessions.
sessionSchema.index({ status: 1, expiresAt: 1 });

export type SessionDoc = InferSchemaType<typeof sessionSchema>;
export const Session: Model<SessionDoc> =
  models.Session ?? model<SessionDoc>("Session", sessionSchema);
