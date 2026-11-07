import { z } from "zod";
import {
  durationSecSchema,
  languageSchema,
  modeSchema,
  objectIdSchema,
  sessionStatusSchema,
} from "./shared";

export const MAX_MATERIALS_PER_SESSION = 5;

export const createSessionSchema = z.object({
  materialIds: z
    .array(objectIdSchema)
    .min(1, "Choose at least one material")
    .max(
      MAX_MATERIALS_PER_SESSION,
      `Choose at most ${MAX_MATERIALS_PER_SESSION} materials`,
    )
    // The same material twice would only repeat its text in the prompt.
    .transform((ids) => [...new Set(ids.map((id) => id.toLowerCase()))]),
  mode: modeSchema,
  language: languageSchema,
  durationSec: durationSecSchema,
  recordingConsent: z.boolean().default(false),
  persona: z
    .string()
    .trim()
    .regex(/^[a-z_]{1,40}$/, "Invalid persona")
    .default("friendly_examiner"),
});
export type CreateSessionInput = z.infer<typeof createSessionSchema>;

export const listSessionsQuerySchema = z.object({
  status: sessionStatusSchema.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: objectIdSchema.optional(),
});
export type ListSessionsQuery = z.infer<typeof listSessionsQuerySchema>;
