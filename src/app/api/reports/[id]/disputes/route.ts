import { requireUser } from '@/lib/auth';
import { toErrorResponse } from '@/lib/errors';
import { createDisputeSchema } from '@/lib/validation/disputes';
import { createDispute } from '@/services/disputes/create-dispute';

export async function POST(
   req: Request,
   { params }: { params: Promise<{ id: string }> },
) {
   try {
      const user = await requireUser();
      const { id } = await params;
      const input = createDisputeSchema.parse(await req.json());

      return Response.json(await createDispute(user.id, id, input), {
         status: 201,
      });
   } catch (err) {
      return toErrorResponse(err);
   }
}
