import { requireUser } from '@/lib/auth';
import { toErrorResponse } from '@/lib/errors';
import { deleteMeSchema, updateMeSchema } from '@/lib/validation/auth';
import { deleteAccount } from '@/services/users/delete-account';
import { getMe } from '@/services/users/get-me';
import { updateMe } from '@/services/users/update-me';

export async function GET() {
   try {
      const user = await requireUser();

      return Response.json(await getMe(user.id));
   } catch (err) {
      return toErrorResponse(err);
   }
}

export async function PATCH(req: Request) {
   try {
      const user = await requireUser();
      const input = updateMeSchema.parse(await req.json());

      return Response.json(await updateMe(user.id, input));
   } catch (err) {
      return toErrorResponse(err);
   }
}

export async function DELETE(req: Request) {
   try {
      const user = await requireUser();
      const input = deleteMeSchema.parse(await req.json());
      await deleteAccount(user.id, input);

      return new Response(null, { status: 204 });
   } catch (err) {
      return toErrorResponse(err);
   }
}
