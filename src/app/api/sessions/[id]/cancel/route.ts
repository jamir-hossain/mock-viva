import { requireUser } from '@/lib/auth';
import { toErrorResponse } from '@/lib/errors';
import { cancelSession } from '@/services/sessions/cancel-session';

export async function POST(
   _req: Request,
   { params }: { params: Promise<{ id: string }> },
) {
   try {
      const user = await requireUser();
      const { id } = await params;
      await cancelSession(user.id, id);

      return new Response(null, { status: 204 });
   } catch (err) {
      return toErrorResponse(err);
   }
}
