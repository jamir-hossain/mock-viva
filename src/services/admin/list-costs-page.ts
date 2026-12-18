import { connectDb } from '@/lib/db';
import {
   buildPagination,
   escapeRegex,
   resolvePage,
   type ListParams,
} from '@/lib/pagination';
import { Session } from '@/models/session';
import { User } from '@/models/user';

export const COSTS_FILTER_KEY = 'costs';

// What each conversation cost in AI services (offset pages), with totals for the whole filtered range.
// Search matches the student's name or email. The cursor version in list-costs.ts stays for the API.
export async function listCostsPage(
   params: ListParams,
   path: string,
   { from }: { from?: Date } = {},
): Promise<{ list: Pagination<AdminCostRowDto>; totals: AdminCostTotals }> {
   await connectDb();

   let userFilter = {};

   if (params.search) {
      const re = { $regex: escapeRegex(params.search), $options: 'i' };
      const matches = await User.find({ $or: [{ name: re }, { email: re }] })
         .select('_id')
         .lean();
      userFilter = { userId: { $in: matches.map((u) => u._id) } };
   }
   const range = {
      cost: { $exists: true },
      ...(from ? { createdAt: { $gte: from } } : {}),
      ...userFilter,
   };

   const total = await Session.countDocuments(range);
   const { currentPage, lastPage, skip } = resolvePage(
      total,
      params.page,
      params.perPage,
   );

   const [rows, agg] = await Promise.all([
      Session.find(range)
         .sort({ createdAt: -1, _id: -1 })
         .skip(skip)
         .limit(params.perPage)
         .select(
            'userId mode language status secondsUsed createdAt voiceProvider voiceModel cost',
         )
         .lean(),
      Session.aggregate<{
         totalUsd: number;
         planUsd: number;
         voiceUsd: number;
         evaluationUsd: number;
         unpricedSessions: number;
         seconds: number;
      }>([
         { $match: range },
         {
            $group: {
               _id: null,
               totalUsd: { $sum: { $ifNull: ['$cost.totalUsd', 0] } },
               planUsd: { $sum: { $ifNull: ['$cost.planUsd', 0] } },
               voiceUsd: { $sum: { $ifNull: ['$cost.voiceUsd', 0] } },
               evaluationUsd: { $sum: { $ifNull: ['$cost.evaluationUsd', 0] } },
               unpricedSessions: {
                  $sum: {
                     $cond: [
                        {
                           $gt: [
                              { $size: { $ifNull: ['$cost.unpriced', []] } },
                              0,
                           ],
                        },
                        1,
                        0,
                     ],
                  },
               },
               seconds: { $sum: { $ifNull: ['$secondsUsed', 0] } },
            },
         },
      ]),
   ]);

   const users = rows.length
      ? await User.find({ _id: { $in: rows.map((s) => s.userId) } })
           .select('name email')
           .lean()
      : [];
   const userById = new Map(users.map((u) => [u._id.toString(), u]));

   const data: AdminCostRowDto[] = rows.map((s) => {
      const user = userById.get(s.userId.toString());

      return {
         id: s._id.toString(),
         createdAt: new Date(s.createdAt).toISOString(),
         user: user ? { name: user.name, email: user.email } : null,
         mode: s.mode,
         language: s.language,
         status: s.status,
         minutes: Math.round(((s.secondsUsed ?? 0) / 60) * 10) / 10,
         voice:
            s.voiceProvider && s.voiceModel
               ? `${s.voiceProvider}/${s.voiceModel}`
               : null,
         planUsd: s.cost?.planUsd ?? null,
         voiceUsd: s.cost?.voiceUsd ?? null,
         evaluationUsd: s.cost?.evaluationUsd ?? null,
         totalUsd: s.cost?.totalUsd ?? 0,
         unpriced: s.cost?.unpriced ?? [],
      };
   });

   const t = agg[0];

   return {
      list: buildPagination({
         data,
         total,
         perPage: params.perPage,
         path,
         filterKey: COSTS_FILTER_KEY,
         currentPage,
         lastPage,
         params,
      }),
      totals: {
         sessions: total,
         totalUsd: t?.totalUsd ?? 0,
         planUsd: t?.planUsd ?? 0,
         voiceUsd: t?.voiceUsd ?? 0,
         evaluationUsd: t?.evaluationUsd ?? 0,
         unpricedSessions: t?.unpricedSessions ?? 0,
         minutes: Math.round(((t?.seconds ?? 0) / 60) * 10) / 10,
      },
   };
}
