import { connectDb } from '@/lib/db';
import type { ListSessionsQuery } from '@/lib/validation/sessions';
import { Report } from '@/models/report';
import { Session } from '@/models/session';
import { scheduleEvaluation } from '@/services/evaluation/schedule-evaluation';
import { cleanupSessions } from './cleanup-sessions';
import { toSessionSummaryDto } from './session-dto';

export async function listSessions(
   userId: string,
   { status, limit, cursor }: ListSessionsQuery,
) {
   await connectDb();
   scheduleEvaluation(await cleanupSessions(userId));
   // Ownership is in the query. One extra row tells us whether another page exists.
   const rows = await Session.find({
      userId,
      ...(status ? { status } : {}),
      ...(cursor ? { _id: { $lt: cursor } } : {}),
   })
      .sort({ _id: -1 })
      .limit(limit + 1)
      .lean();

   const page = rows.slice(0, limit);
   const reports = await Report.find({
      sessionId: { $in: page.map((s) => s._id) },
   })
      .select('sessionId overallScore')
      .lean();
   const scoreBySession = new Map(
      reports.map((r) => [r.sessionId.toString(), r.overallScore]),
   );

   return {
      items: page.map((s) =>
         toSessionSummaryDto(
            s as Parameters<typeof toSessionSummaryDto>[0],
            scoreBySession.get(s._id.toString()) ?? null,
         ),
      ),
      nextCursor:
         rows.length > limit ? page[page.length - 1]._id.toString() : null,
   };
}
