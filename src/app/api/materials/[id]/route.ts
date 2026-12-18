import { requireUser } from '@/lib/auth';
import { toErrorResponse } from '@/lib/errors';
import { updateMaterialSchema } from '@/lib/validation/materials';
import { deleteMaterial } from '@/services/materials/delete-material';
import { getMaterial } from '@/services/materials/get-material';
import { updateMaterial } from '@/services/materials/update-material';

type Context = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Context) {
   try {
      const user = await requireUser();
      const { id } = await params;

      return Response.json(await getMaterial(user.id, id));
   } catch (err) {
      return toErrorResponse(err);
   }
}

export async function PATCH(req: Request, { params }: Context) {
   try {
      const user = await requireUser();
      const { id } = await params;
      const input = updateMaterialSchema.parse(await req.json());

      return Response.json(await updateMaterial(user.id, id, input));
   } catch (err) {
      return toErrorResponse(err);
   }
}

export async function DELETE(_req: Request, { params }: Context) {
   try {
      const user = await requireUser();
      const { id } = await params;
      await deleteMaterial(user.id, id);

      return new Response(null, { status: 204 });
   } catch (err) {
      return toErrorResponse(err);
   }
}
