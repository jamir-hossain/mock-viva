import { connectDb } from '@/lib/db';
import { ApiError } from '@/lib/errors';
import { assertObjectId } from '@/lib/object-id';
import { Material } from '@/models/material';
import { toMaterialDto } from './material-dto';

export async function getMaterial(userId: string, materialId: string) {
   assertObjectId(materialId, 'Material');
   await connectDb();
   const material = await Material.findOne({ _id: materialId, userId });

   if (!material) throw new ApiError(404, 'NOT_FOUND', 'Material not found');

   return toMaterialDto(material);
}
