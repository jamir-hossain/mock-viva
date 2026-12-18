import { requireAdmin } from '@/lib/auth';
import { toErrorResponse } from '@/lib/errors';
import { adminUsageQuerySchema } from '@/lib/validation/admin';
import { getUsage } from '@/services/admin/get-usage';

export async function GET(req: Request) {
   try {
      await requireAdmin();
      const query = adminUsageQuerySchema.parse(
         Object.fromEntries(new URL(req.url).searchParams),
      );

      return Response.json(await getUsage(query));
   } catch (err) {
      return toErrorResponse(err);
   }
}
