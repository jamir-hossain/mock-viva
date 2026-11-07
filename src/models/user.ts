import {
  model,
  models,
  Schema,
  type InferSchemaType,
  type Model,
} from "mongoose";
import { LANGUAGES, ROLES } from "@/lib/constants";

const userSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 60,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      unique: true,
    },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ROLES, default: "student" },
    monthlyMinuteAllowance: {
      type: Number,
      default: () => Number(process.env.DEFAULT_MONTHLY_MINUTES) || 60,
    },
    secondsUsedThisPeriod: { type: Number, default: 0 },
    periodStart: { type: Date, default: () => new Date() },
    preferredLanguage: { type: String, enum: LANGUAGES, default: "en" },
    isDisabled: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export type UserDoc = InferSchemaType<typeof userSchema>;
export const User: Model<UserDoc> =
  models.User ?? model<UserDoc>("User", userSchema);
