import { requireUser } from '@/lib/auth';
import { toErrorResponse } from '@/lib/errors';
import { saveTurnsSchema } from '@/lib/validation/sessions';
import { saveTurns } from '@/services/sessions/save-turns';

export async function POST(
   req: Request,
   { params }: { params: Promise<{ id: string }> },
) {
   try {
      const user = await requireUser();
      const { id } = await params;
      const input = saveTurnsSchema.parse(await req.json());

      return Response.json(await saveTurns(user.id, id, input));
   } catch (err) {
      return toErrorResponse(err);
   }
}
