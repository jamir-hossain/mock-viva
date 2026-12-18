import { connectDb } from '@/lib/db';
import { ApiError } from '@/lib/errors';
import type { CreateMaterialInput } from '@/lib/validation/materials';
import { Material } from '@/models/material';
import {
   consumeRateLimit,
   uploadLimit,
} from '@/services/rate-limit/rate-limit';
import { cleanText } from './clean-text';
import { extractTextFromFile } from './extract-text';
import { MAX_TEXT_CHARS } from './limits';
import { toCreatedMaterialDto } from './material-dto';
import { splitIntoSections } from './split-sections';

export async function createMaterial(
   userId: string,
   input: CreateMaterialInput,
) {
   // Before the file is read: refused requests should cost as little as possible.
   await consumeRateLimit(uploadLimit(userId));

   const extracted = input.file
      ? await extractTextFromFile(input.file)
      : { text: cleanText(input.text), sourceType: 'text' as const };

   if (!extracted.text) {
      throw new ApiError(400, 'EMPTY_TEXT', 'No readable text found');
   }
   // Rejecting is safer than silently cutting off the end of someone's notes.
   if (extracted.text.length > MAX_TEXT_CHARS) {
      throw new ApiError(
         400,
         'VALIDATION_ERROR',
         'Text is too long (200,000 characters at most). Split it into several materials.',
         { text: 'Too long' },
      );
   }

   await connectDb();
   const material = await Material.create({
      userId,
      title: input.title,
      kind: input.kind,
      sourceType: extracted.sourceType,
      // Only the name is kept; the file itself is discarded.
      originalFileName: input.file?.name.slice(0, 255),
      text: extracted.text,
      sections: splitIntoSections(extracted.text),
      charCount: extracted.text.length,
   });

   return toCreatedMaterialDto(material);
}
