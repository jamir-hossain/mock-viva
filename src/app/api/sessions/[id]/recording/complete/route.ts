import { requireUser } from '@/lib/auth';
import { toErrorResponse } from '@/lib/errors';
import { recordingCompleteSchema } from '@/lib/validation/recordings';
import { completeRecording } from '@/services/recordings/complete-recording';

export async function POST(
   req: Request,
   { params }: { params: Promise<{ id: string }> },
) {
   try {
      const user = await requireUser();
      const { id } = await params;
      const input = recordingCompleteSchema.parse(await req.json());

      return Response.json(await completeRecording(user.id, id, input));
   } catch (err) {
      return toErrorResponse(err);
   }
}
