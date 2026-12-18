import { connectDb } from '@/lib/db';
import type { AdminUsageQuery } from '@/lib/validation/admin';
import { Plan } from '@/models/plan';
import { Report } from '@/models/report';
import { Session } from '@/models/session';

const DAY_MS = 86_400_000;

export async function getUsage(
   { from, to }: AdminUsageQuery,
   now = new Date(),
) {
   await connectDb();
   // Default: the last 30 days. Sessions are counted by when they were created.
   const end = to ?? now;
   const start = from ?? new Date(end.getTime() - 30 * DAY_MS);
   const range = { createdAt: { $gte: start, $lte: end } };

   const [totals, byDay, byLanguage, voice, planTokens, evalTokens] =
      await Promise.all([
         Session.aggregate<{
            _id: null;
            totalSessions: number;
            totalSeconds: number;
            failedSessions: number;
            aiCostUsd: number;
            sessionsWithCost: number;
         }>([
            { $match: range },
            {
               $group: {
                  _id: null,
                  totalSessions: { $sum: 1 },
                  totalSeconds: { $sum: { $ifNull: ['$secondsUsed', 0] } },
                  // The cost stored on each session when its parts happened (see services/costs).
                  aiCostUsd: { $sum: { $ifNull: ['$cost.totalUsd', 0] } },
                  sessionsWithCost: {
                     $sum: { $cond: [{ $ifNull: ['$cost', false] }, 1, 0] },
                  },
                  failedSessions: {
                     $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] },
                  },
               },
            },
         ]),
         Session.aggregate<{ _id: string; sessions: number; minutes: number }>([
            { $match: range },
            {
               $group: {
                  _id: {
                     $dateToString: {
                        format: '%Y-%m-%d',
                        date: '$createdAt',
                        timezone: 'UTC',
                     },
                  },
                  sessions: { $sum: 1 },
                  seconds: { $sum: { $ifNull: ['$secondsUsed', 0] } },
               },
            },
            { $sort: { _id: 1 } },
            {
               $project: {
                  sessions: 1,
                  minutes: { $round: [{ $divide: ['$seconds', 60] }, 1] },
               },
            },
         ]),
         Session.aggregate<{ _id: string; sessions: number }>([
            { $match: range },
            { $group: { _id: '$language', sessions: { $sum: 1 } } },
         ]),
         // Voice time per provider and model, from the calls that really started.
         Session.aggregate<{
            _id: { provider?: string; model?: string };
            sessions: number;
            seconds: number;
         }>([
            { $match: { ...range, voiceProvider: { $exists: true } } },
            {
               $group: {
                  _id: { provider: '$voiceProvider', model: '$voiceModel' },
                  sessions: { $sum: 1 },
                  seconds: { $sum: { $ifNull: ['$secondsUsed', 0] } },
               },
            },
         ]),
         tokensByModel(Plan, range),
         tokensByModel(Report, range),
      ]);

   const t = totals[0];
   const inputTokens = [...planTokens, ...evalTokens].reduce(
      (sum, r) => sum + r.inputTokens,
      0,
   );
   const outputTokens = [...planTokens, ...evalTokens].reduce(
      (sum, r) => sum + r.outputTokens,
      0,
   );

   return {
      from: start,
      to: end,
      totalSessions: t?.totalSessions ?? 0,
      totalMinutes: Math.round(((t?.totalSeconds ?? 0) / 60) * 10) / 10,
      failedSessions: t?.failedSessions ?? 0,
      sessionsByDay: byDay.map((d) => ({
         date: d._id,
         sessions: d.sessions,
         minutes: d.minutes,
      })),
      byLanguage: Object.fromEntries(
         byLanguage.map((l) => [l._id, l.sessions]),
      ),
      voice: voice.map((v) => ({
         provider: v._id.provider ?? 'unknown',
         model: v._id.model ?? 'unknown',
         sessions: v.sessions,
         minutes: Math.round((v.seconds / 60) * 10) / 10,
      })),
      llm: {
         plan: planTokens,
         evaluation: evalTokens,
         inputTokens,
         outputTokens,
      },
      // null when no prices are set in .env (see cost-rates.ts).
      // Added up from what each session stored, not worked out again from today's prices.
      aiCostUsd: t?.aiCostUsd ?? 0,
      sessionsWithCost: t?.sessionsWithCost ?? 0,
   };
}

type TokenRow = { model: string; inputTokens: number; outputTokens: number };

// Token totals per model for plans or reports created in the range.
async function tokensByModel(
   collection: typeof Plan | typeof Report,
   range: { createdAt: { $gte: Date; $lte: Date } },
): Promise<TokenRow[]> {
   const rows = await (collection as typeof Plan).aggregate<{
      _id: string;
      inputTokens: number;
      outputTokens: number;
   }>([
      { $match: range },
      {
         $group: {
            _id: '$model',
            inputTokens: { $sum: { $ifNull: ['$inputTokens', 0] } },
            outputTokens: { $sum: { $ifNull: ['$outputTokens', 0] } },
         },
      },
      { $sort: { _id: 1 } },
   ]);

   return rows.map((r) => ({
      model: r._id ?? 'unknown',
      inputTokens: r.inputTokens,
      outputTokens: r.outputTokens,
   }));
}
