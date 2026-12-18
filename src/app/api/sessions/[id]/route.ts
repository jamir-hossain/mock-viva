import { requireUser } from '@/lib/auth';
import { toErrorResponse } from '@/lib/errors';
import { deleteSession } from '@/services/sessions/delete-session';
import { getSession } from '@/services/sessions/get-session';

// This read can close an expired call and start its evaluation, which runs within this limit.
export const maxDuration = 120;

type Context = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Context) {
   try {
      const user = await requireUser();
      const { id } = await params;

      return Response.json(await getSession(user.id, id));
   } catch (err) {
      return toErrorResponse(err);
   }
}

export async function DELETE(_req: Request, { params }: Context) {
   try {
      const user = await requireUser();
      const { id } = await params;
      await deleteSession(user.id, id);

      return new Response(null, { status: 204 });
   } catch (err) {
      return toErrorResponse(err);
   }
}
