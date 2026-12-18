import { requireUser } from '@/lib/auth';
import { toErrorResponse } from '@/lib/errors';
import { recordingUploadSchema } from '@/lib/validation/recordings';
import { createRecordingUpload } from '@/services/recordings/create-recording-upload';

export async function POST(
   req: Request,
   { params }: { params: Promise<{ id: string }> },
) {
   try {
      const user = await requireUser();
      const { id } = await params;
      const input = recordingUploadSchema.parse(await req.json());

      return Response.json(await createRecordingUpload(user.id, id, input));
   } catch (err) {
      return toErrorResponse(err);
   }
}
