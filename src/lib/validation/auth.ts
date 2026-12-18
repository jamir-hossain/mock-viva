import { z } from 'zod';
import { languageSchema } from './shared';

const emailSchema = z
   .string()
   .trim()
   .toLowerCase()
   .pipe(z.email('Enter a valid email'));

export const registerSchema = z.object({
   name: z.string().trim().min(2, 'Name must be at least 2 characters').max(60),
   email: emailSchema,
   // bcrypt only uses the first 72 bytes, so cap the length.
   password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(72),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
   email: emailSchema,
   password: z.string().min(1).max(72),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const updateMeSchema = z
   .object({
      name: z.string().trim().min(2).max(60).optional(),
      preferredLanguage: languageSchema.optional(),
   })
   .refine((v) => v.name !== undefined || v.preferredLanguage !== undefined, {
      message: 'Provide name or preferredLanguage',
   });
export type UpdateMeInput = z.infer<typeof updateMeSchema>;

export const deleteMeSchema = z.object({
   password: z.string().min(1, 'Enter your password').max(72),
});
export type DeleteMeInput = z.infer<typeof deleteMeSchema>;
