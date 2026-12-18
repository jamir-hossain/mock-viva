import { z } from 'zod';
import {
   DIFFICULTIES,
   DURATIONS_SEC,
   LANGUAGES,
   MATERIAL_KINDS,
   MODES,
   SESSION_STATUSES,
   SPEAKERS,
} from '@/lib/constants';

export const languageSchema = z.enum(LANGUAGES);
export const modeSchema = z.enum(MODES);
export const materialKindSchema = z.enum(MATERIAL_KINDS);
export const sessionStatusSchema = z.enum(SESSION_STATUSES);
export const speakerSchema = z.enum(SPEAKERS);
export const difficultySchema = z.enum(DIFFICULTIES);
export const durationSecSchema = z.union(
   DURATIONS_SEC.map((d) => z.literal(d)) as unknown as [
      z.ZodLiteral<300>,
      z.ZodLiteral<600>,
      z.ZodLiteral<1200>,
   ],
);

export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

export const transcriptTurnSchema = z.object({
   seq: z.number().int().min(0),
   speaker: speakerSchema,
   text: z.string().min(1).max(4000),
   startedAtMs: z.number().int().min(0),
   endedAtMs: z.number().int().min(0),
});
export type TranscriptTurnInput = z.infer<typeof transcriptTurnSchema>;
