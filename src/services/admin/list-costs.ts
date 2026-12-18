import { connectDb } from '@/lib/db';
import type { ListCostsQuery } from '@/lib/validation/admin';
import { Session } from '@/models/session';
import { User } from '@/models/user';

// What each conversation cost in AI services, newest first, with totals for the whole range (not just the
// page). Only sessions that have a stored cost are listed: every session gets one when its plan is made.
export async function listCosts({ from, to, limit, cursor }: ListCostsQuery) {
   await connectDb();
   const range = {
      cost: { $exists: true },
      ...(from || to
         ? {
              createdAt: {
                 ...(from ? { $gte: from } : {}),
                 ...(to ? { $lte: to } : {}),
              },
           }
         : {}),
   };

   const [rows, totals] = await Promise.all([
      Session.find({ ...range, ...(cursor ? { _id: { $lt: cursor } } : {}) })
         .sort({ _id: -1 })
         .limit(limit + 1)
         .select(
            'userId mode language status secondsUsed createdAt voiceProvider voiceModel cost',
         )
         .lean(),
      Session.aggregate<{
         sessions: number;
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
               sessions: { $sum: 1 },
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

   const page = rows.slice(0, limit);
   const users = await User.find({ _id: { $in: page.map((s) => s.userId) } })
      .select('name email')
      .lean();
   const userById = new Map(users.map((u) => [u._id.toString(), u]));

   const t = totals[0];

   return {
      totals: {
         sessions: t?.sessions ?? 0,
         totalUsd: t?.totalUsd ?? 0,
         planUsd: t?.planUsd ?? 0,
         voiceUsd: t?.voiceUsd ?? 0,
         evaluationUsd: t?.evaluationUsd ?? 0,
         // Sessions where some part had no known price, so the totals above are a little low.
         unpricedSessions: t?.unpricedSessions ?? 0,
         minutes: Math.round(((t?.seconds ?? 0) / 60) * 10) / 10,
      },
      items: page.map((s) => {
         const user = userById.get(s.userId.toString());

         return {
            id: s._id.toString(),
            createdAt: s.createdAt,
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
      }),
      nextCursor:
         rows.length > limit ? page[page.length - 1]._id.toString() : null,
   };
}
