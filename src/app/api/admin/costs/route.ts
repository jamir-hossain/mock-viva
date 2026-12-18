import { requireAdmin } from '@/lib/auth';
import { toErrorResponse } from '@/lib/errors';
import { listCostsQuerySchema } from '@/lib/validation/admin';
import { listCosts } from '@/services/admin/list-costs';

export async function GET(req: Request) {
   try {
      await requireAdmin();
      const query = listCostsQuerySchema.parse(
         Object.fromEntries(new URL(req.url).searchParams),
      );

      return Response.json(await listCosts(query));
   } catch (err) {
      return toErrorResponse(err);
   }
}
