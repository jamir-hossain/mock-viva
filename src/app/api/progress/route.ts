import { requireUser } from '@/lib/auth';
import { toErrorResponse } from '@/lib/errors';
import { getProgress } from '@/services/progress/get-progress';

export async function GET() {
   try {
      const user = await requireUser();

      return Response.json(await getProgress(user.id));
   } catch (err) {
      return toErrorResponse(err);
   }
}
