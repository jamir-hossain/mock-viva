import { z } from 'zod';
import { ROLES } from '@/lib/constants';
import { registerSchema } from './auth';
import { objectIdSchema } from './shared';

export const listAdminUsersQuerySchema = z.object({
   q: z.string().trim().max(100).optional(),
   limit: z.coerce.number().int().min(1).max(50).default(20),
   cursor: objectIdSchema.optional(),
});
export type ListAdminUsersQuery = z.infer<typeof listAdminUsersQuerySchema>;

export const updateAdminUserSchema = z
   .object({
      monthlyMinuteAllowance: z.number().int().min(0).max(100_000).optional(),
      isDisabled: z.boolean().optional(),
      role: z.enum(ROLES).optional(),
   })
   .refine(
      (v) =>
         v.monthlyMinuteAllowance !== undefined ||
         v.isDisabled !== undefined ||
         v.role !== undefined,
      { message: 'Provide monthlyMinuteAllowance, isDisabled or role' },
   );
export type UpdateAdminUserInput = z.infer<typeof updateAdminUserSchema>;

const dateSchema = z.coerce.date();
export const adminUsageQuerySchema = z
   .object({ from: dateSchema.optional(), to: dateSchema.optional() })
   .refine((v) => !v.from || !v.to || v.from <= v.to, {
      message: 'from must be before to',
      path: ['from'],
   });
export type AdminUsageQuery = z.infer<typeof adminUsageQuerySchema>;

// The same rules as signing up (name, email, a password of at least 8 characters). The role is not an
// input: this always creates an examiner.
export const createExaminerSchema = registerSchema;
export type CreateExaminerInput = z.infer<typeof createExaminerSchema>;

// The AI cost list: sessions newest first, optionally within a date range.
export const listCostsQuerySchema = z
   .object({
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
      limit: z.coerce.number().int().min(1).max(50).default(20),
      cursor: objectIdSchema.optional(),
   })
   .refine((v) => !v.from || !v.to || v.from <= v.to, {
      message: 'from must be before to',
      path: ['from'],
   });
export type ListCostsQuery = z.infer<typeof listCostsQuerySchema>;
