import { connectDb, withTransaction } from '@/lib/db';
import { ApiError } from '@/lib/errors';
import { assertObjectId } from '@/lib/object-id';
import { Material } from '@/models/material';
import { TopicProgress } from '@/models/topic-progress';

// Past sessions keep working: they show "material deleted" (docs/dev-plan/02-data-model.md).
// The topic scores of the material go with it: there is nothing left to review.
export async function deleteMaterial(
   userId: string,
   materialId: string,
): Promise<void> {
   assertObjectId(materialId, 'Material');
   await connectDb();
   await withTransaction(async (tx) => {
      const result = await Material.deleteOne(
         { _id: materialId, userId },
         { session: tx },
      );

      if (result.deletedCount === 0)
         throw new ApiError(404, 'NOT_FOUND', 'Material not found');
      await TopicProgress.deleteMany({ userId, materialId }, { session: tx });
   });
}
