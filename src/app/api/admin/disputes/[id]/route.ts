import { requireAdmin } from '@/lib/auth';
import { toErrorResponse } from '@/lib/errors';
import { updateDisputeSchema } from '@/lib/validation/disputes';
import { objectIdSchema } from '@/lib/validation/shared';
import { updateDispute } from '@/services/admin/update-dispute';

export async function PATCH(
   req: Request,
   { params }: { params: Promise<{ id: string }> },
) {
   try {
      await requireAdmin();
      const id = objectIdSchema.parse((await params).id);
      const input = updateDisputeSchema.parse(await req.json());

      return Response.json(await updateDispute(id, input));
   } catch (err) {
      return toErrorResponse(err);
   }
}
