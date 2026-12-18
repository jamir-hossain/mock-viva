import { DEFAULT_PERSONA, PERSONA_KEYS } from '@/lib/personas';
import { z } from 'zod';
import {
   durationSecSchema,
   transcriptTurnSchema,
   languageSchema,
   modeSchema,
   objectIdSchema,
   sessionStatusSchema,
} from './shared';

export const MAX_MATERIALS_PER_SESSION = 5;

export const createSessionSchema = z.object({
   materialIds: z
      .array(objectIdSchema)
      .min(1, 'Choose at least one material')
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
   persona: z.enum(PERSONA_KEYS, 'Invalid persona').default(DEFAULT_PERSONA),
});
export type CreateSessionInput = z.infer<typeof createSessionSchema>;

export const listSessionsQuerySchema = z.object({
   status: sessionStatusSchema.optional(),
   limit: z.coerce.number().int().min(1).max(50).default(20),
   cursor: objectIdSchema.optional(),
});
export type ListSessionsQuery = z.infer<typeof listSessionsQuerySchema>;

export const MAX_TURNS_PER_BATCH = 50;

export const saveTurnsSchema = z.object({
   turns: z
      .array(
         transcriptTurnSchema.refine((t) => t.endedAtMs >= t.startedAtMs, {
            message: 'endedAtMs must not be before startedAtMs',
         }),
      )
      .min(1)
      .max(
         MAX_TURNS_PER_BATCH,
         `Send at most ${MAX_TURNS_PER_BATCH} turns at a time`,
      ),
});
export type SaveTurnsInput = z.infer<typeof saveTurnsSchema>;

export const endSessionSchema = z.object({
   reason: z.enum(['student_ended', 'time_up', 'disconnected']),
});
export type EndSessionInput = z.infer<typeof endSessionSchema>;
