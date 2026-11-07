import { connectDb } from "@/lib/db";
import { ApiError } from "@/lib/errors";
import { assertObjectId } from "@/lib/object-id";
import { Material } from "@/models/material";

// Past sessions keep working: they show "material deleted" (docs/dev-plan/02-data-model.md).
export async function deleteMaterial(
  userId: string,
  materialId: string,
): Promise<void> {
  assertObjectId(materialId, "Material");
  await connectDb();
  const result = await Material.deleteOne({ _id: materialId, userId });
  if (result.deletedCount === 0)
    throw new ApiError(404, "NOT_FOUND", "Material not found");
}
