import { z } from 'zod';
import { DISPUTE_STATUSES } from '@/lib/constants';
import { objectIdSchema } from './shared';

export const createDisputeSchema = z.object({
   questionId: z.string().trim().min(1).max(40),
   comment: z
      .string()
      .trim()
      .min(1, 'Tell us briefly what looks wrong')
      .max(500, 'At most 500 characters'),
});
export type CreateDisputeInput = z.infer<typeof createDisputeSchema>;

export const listDisputesQuerySchema = z.object({
   status: z.enum(DISPUTE_STATUSES).optional(),
   limit: z.coerce.number().int().min(1).max(50).default(20),
   cursor: objectIdSchema.optional(),
});
export type ListDisputesQuery = z.infer<typeof listDisputesQuerySchema>;

export const updateDisputeSchema = z.object({
   status: z.enum(DISPUTE_STATUSES),
});
export type UpdateDisputeInput = z.infer<typeof updateDisputeSchema>;
