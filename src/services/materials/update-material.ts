import { connectDb } from '@/lib/db';
import { ApiError } from '@/lib/errors';
import { assertObjectId } from '@/lib/object-id';
import type { UpdateMaterialInput } from '@/lib/validation/materials';
import { Material } from '@/models/material';
import { toMaterialDto } from './material-dto';
import { splitIntoSections } from './split-sections';

export async function updateMaterial(
   userId: string,
   materialId: string,
   input: UpdateMaterialInput,
) {
   assertObjectId(materialId, 'Material');
   await connectDb();
   const material = await Material.findOne({ _id: materialId, userId });

   if (!material) throw new ApiError(404, 'NOT_FOUND', 'Material not found');

   if (input.title !== undefined) material.title = input.title;
   if (input.text !== undefined) {
      // The student corrected this text on purpose, so it is stored as typed, not re-cleaned.
      material.text = input.text;
      material.set('sections', splitIntoSections(input.text));
      material.charCount = input.text.length;
   }

   await material.save();

   return toMaterialDto(material);
}
