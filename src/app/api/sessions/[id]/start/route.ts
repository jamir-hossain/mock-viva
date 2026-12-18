import { requireUser } from '@/lib/auth';
import { toErrorResponse } from '@/lib/errors';
import { startSession } from '@/services/sessions/start-session';

export async function POST(
   _req: Request,
   { params }: { params: Promise<{ id: string }> },
) {
   try {
      const user = await requireUser();
      const { id } = await params;

      return Response.json(await startSession(user.id, id));
   } catch (err) {
      return toErrorResponse(err);
   }
}
