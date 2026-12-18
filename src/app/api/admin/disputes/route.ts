import { requireAdmin } from '@/lib/auth';
import { toErrorResponse } from '@/lib/errors';
import { listDisputesQuerySchema } from '@/lib/validation/disputes';
import { listDisputes } from '@/services/admin/list-disputes';

export async function GET(req: Request) {
   try {
      await requireAdmin();
      const query = listDisputesQuerySchema.parse(
         Object.fromEntries(new URL(req.url).searchParams),
      );

      return Response.json(await listDisputes(query));
   } catch (err) {
      return toErrorResponse(err);
   }
}
