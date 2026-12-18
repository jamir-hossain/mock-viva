import { connectDb } from '@/lib/db';
import {
   buildPagination,
   escapeRegex,
   resolvePage,
   type ListParams,
} from '@/lib/pagination';
import { Material } from '@/models/material';
import { TopicProgress } from '@/models/topic-progress';
import { WEAK_BELOW } from './topic-scores';

export const TOPICS_FILTER_KEY = 'topics';
export const TOPICS_LEVEL_PARAM = `${TOPICS_FILTER_KEY}_level`;

export const TOPIC_LEVELS = ['weak', 'strong'] as const;
export type TopicLevel = (typeof TOPIC_LEVELS)[number];

/** Reads `topics_level` from the page's search params; anything else means "all". */
export function parseTopicLevel(
   raw: Record<string, string | string[] | undefined>,
): TopicLevel | undefined {
   const v = raw[TOPICS_LEVEL_PARAM];
   const value = Array.isArray(v) ? v[0] : v;

   return TOPIC_LEVELS.find((l) => l === value);
}

// The student's topics, weakest first, as an offset-paginated list for the Progress page. Search
// matches the topic or the title of its material; `level` keeps only weak (under 6/10) or strong ones.
// Ownership is in every query.
export async function listTopicsPage(
   userId: string,
   params: ListParams,
   path: string,
   { level }: { level?: TopicLevel } = {},
): Promise<Pagination<TopicRowDto>> {
   await connectDb();

   const pattern = params.search
      ? { $regex: escapeRegex(params.search), $options: 'i' }
      : null;
   let searchFilter = {};

   if (pattern) {
      const materials = await Material.find({ userId, title: pattern })
         .select('_id')
         .lean();
      searchFilter = {
         $or: [
            { topic: pattern },
            { materialId: { $in: materials.map((m) => m._id) } },
         ],
      };
   }
   const levelFilter =
      level === 'weak'
         ? { rollingScore: { $lt: WEAK_BELOW } }
         : level === 'strong'
           ? { rollingScore: { $gte: WEAK_BELOW } }
           : {};
   const filter = { userId, ...searchFilter, ...levelFilter };

   const total = await TopicProgress.countDocuments(filter);
   const { currentPage, lastPage, skip } = resolvePage(
      total,
      params.page,
      params.perPage,
   );

   const rows = await TopicProgress.find(filter)
      .sort({ rollingScore: 1, lastPracticedAt: 1, _id: 1 })
      .skip(skip)
      .limit(params.perPage)
      .lean();

   // Material titles for this page only: one query, not one per row.
   const materials = await Material.find({
      userId,
      _id: { $in: [...new Set(rows.map((r) => r.materialId.toString()))] },
   })
      .select('title')
      .lean();
   const titleById = new Map(materials.map((m) => [m._id.toString(), m.title]));

   const data: TopicRowDto[] = rows.map((r) => ({
      id: r._id.toString(),
      // Topic records written before timestamps were kept have no createdAt/updatedAt.
      createdAt: (r.createdAt ?? r.lastPracticedAt).toISOString(),
      updatedAt: (r.updatedAt ?? r.lastPracticedAt).toISOString(),
      topic: r.topic,
      materialTitle: titleById.get(r.materialId.toString()) ?? null,
      rollingScore: Math.round(r.rollingScore * 10) / 10,
      lastPracticedAt: r.lastPracticedAt.toISOString(),
   }));

   return buildPagination({
      data,
      total,
      perPage: params.perPage,
      path,
      filterKey: TOPICS_FILTER_KEY,
      currentPage,
      lastPage,
      params,
   });
}

/** How many topics are below the weak line, for the note above the table. */
export async function countWeakTopics(userId: string): Promise<number> {
   await connectDb();

   return TopicProgress.countDocuments({
      userId,
      rollingScore: { $lt: WEAK_BELOW },
   });
}
