import {
   model,
   models,
   Schema,
   type InferSchemaType,
   type Model,
} from 'mongoose';

// One document per key and time window: a fixed-window counter shared by every server process.
const rateLimitSchema = new Schema({
   key: { type: String, required: true },
   windowStart: { type: Date, required: true },
   count: { type: Number, default: 0 },
   // MongoDB removes the document itself once this date has passed.
   expiresAt: { type: Date, required: true },
});
rateLimitSchema.index({ key: 1, windowStart: 1 }, { unique: true });
rateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type RateLimitDoc = InferSchemaType<typeof rateLimitSchema>;
export const RateLimit: Model<RateLimitDoc> =
   models.RateLimit ?? model<RateLimitDoc>('RateLimit', rateLimitSchema);
