import { z } from 'zod';
import { materialKindSchema, objectIdSchema } from './shared';

const MAX_TEXT_CHARS = 200_000;

const titleSchema = z.string().trim().min(1, 'Title is required').max(120);
const textSchema = z
   .string()
   .min(1, 'Text is required')
   .max(MAX_TEXT_CHARS, 'Text is too long (200,000 characters at most)');

export const updateMaterialSchema = z
   .object({ title: titleSchema.optional(), text: textSchema.optional() })
   .refine((v) => v.title !== undefined || v.text !== undefined, {
      message: 'Provide title or text',
   });
export type UpdateMaterialInput = z.infer<typeof updateMaterialSchema>;

export const listMaterialsQuerySchema = z.object({
   limit: z.coerce.number().int().min(1).max(50).default(20),
   cursor: objectIdSchema.optional(),
});
export type ListMaterialsQuery = z.infer<typeof listMaterialsQuerySchema>;

// Input for POST /api/materials after the multipart form has been read.
export type CreateMaterialInput = {
   title: string;
   kind: z.infer<typeof materialKindSchema>;
} & ({ text: string; file?: undefined } | { file: File; text?: undefined });

const formFieldsSchema = z.object({
   title: z.string().trim().max(120).optional(),
   kind: materialKindSchema.default('notes'),
   text: z.string().optional(),
});

export function parseCreateMaterialForm(form: FormData): CreateMaterialInput {
   const fields = formFieldsSchema.parse({
      title: form.get('title') ?? undefined,
      kind: form.get('kind') || undefined,
      text: form.get('text') ?? undefined,
   });
   const file = form.get('file');
   const hasFile = file instanceof File && file.size > 0;
   const hasText = fields.text !== undefined && fields.text.trim() !== '';

   if (hasFile === hasText) {
      throw new z.ZodError([
         {
            code: 'custom',
            path: ['file'],
            message: 'Send either a file or text, not both',
            input: undefined,
         },
      ]);
   }
   if (hasFile) {
      // A file's name is a fine default title; only pasted text must be titled.
      const title =
         fields.title || file.name.replace(/\.[^.]+$/, '').slice(0, 120);

      return { title: titleSchema.parse(title), kind: fields.kind, file };
   }

   return {
      title: titleSchema.parse(fields.title ?? ''),
      kind: fields.kind,
      text: textSchema.parse(fields.text),
   };
}
