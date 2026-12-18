import { requireUser } from '@/lib/auth';
import { toErrorResponse } from '@/lib/errors';
import { getRecording } from '@/services/recordings/get-recording';

export async function GET(
   _req: Request,
   { params }: { params: Promise<{ id: string }> },
) {
   try {
      const user = await requireUser();
      const { id } = await params;

      return Response.json(await getRecording(user.id, id));
   } catch (err) {
      return toErrorResponse(err);
   }
}
