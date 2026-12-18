import { requireUser } from '@/lib/auth';
import { toErrorResponse } from '@/lib/errors';
import {
   listMaterialsQuerySchema,
   parseCreateMaterialForm,
} from '@/lib/validation/materials';
import { createMaterial } from '@/services/materials/create-material';
import { listMaterials } from '@/services/materials/list-materials';

export async function POST(req: Request) {
   try {
      const user = await requireUser();
      const input = parseCreateMaterialForm(await req.formData());

      return Response.json(await createMaterial(user.id, input), {
         status: 201,
      });
   } catch (err) {
      return toErrorResponse(err);
   }
}

export async function GET(req: Request) {
   try {
      const user = await requireUser();
      const query = listMaterialsQuerySchema.parse(
         Object.fromEntries(new URL(req.url).searchParams),
      );

      return Response.json(await listMaterials(user.id, query));
   } catch (err) {
      return toErrorResponse(err);
   }
}
