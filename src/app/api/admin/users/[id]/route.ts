import { requireAdmin } from '@/lib/auth';
import { toErrorResponse } from '@/lib/errors';
import { updateAdminUserSchema } from '@/lib/validation/admin';
import { objectIdSchema } from '@/lib/validation/shared';
import { updateUser } from '@/services/admin/update-user';

export async function PATCH(
   req: Request,
   { params }: { params: Promise<{ id: string }> },
) {
   try {
      const admin = await requireAdmin();
      const id = objectIdSchema.parse((await params).id);
      const input = updateAdminUserSchema.parse(await req.json());

      return Response.json(await updateUser(admin.id, id, input));
   } catch (err) {
      return toErrorResponse(err);
   }
}
