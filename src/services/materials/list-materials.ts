import { connectDb } from '@/lib/db';
import type { ListMaterialsQuery } from '@/lib/validation/materials';
import { Material } from '@/models/material';
import { toMaterialSummaryDto } from './material-dto';

export async function listMaterials(
   userId: string,
   { limit, cursor }: ListMaterialsQuery,
) {
   await connectDb();
   // Ownership is part of the query. One extra row tells us whether another page exists.
   const rows = await Material.find({
      userId,
      ...(cursor ? { _id: { $lt: cursor } } : {}),
   })
      .select('title kind charCount createdAt')
      .sort({ _id: -1 })
      .limit(limit + 1)
      .lean();

   const page = rows.slice(0, limit);

   return {
      items: page.map((m) =>
         toMaterialSummaryDto(m as Parameters<typeof toMaterialSummaryDto>[0]),
      ),
      nextCursor:
         rows.length > limit ? page[page.length - 1]._id.toString() : null,
   };
}
