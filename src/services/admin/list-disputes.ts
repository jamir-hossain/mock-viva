import { connectDb } from '@/lib/db';
import type { ListDisputesQuery } from '@/lib/validation/disputes';
import { Dispute } from '@/models/dispute';
import { Plan } from '@/models/plan';
import { Report } from '@/models/report';
import { User } from '@/models/user';

export async function listDisputes({
   status,
   limit,
   cursor,
}: ListDisputesQuery) {
   await connectDb();
   const rows = await Dispute.find({
      ...(status ? { status } : {}),
      ...(cursor ? { _id: { $lt: cursor } } : {}),
   })
      .sort({ _id: -1 })
      .limit(limit + 1)
      .lean();
   const page = rows.slice(0, limit);

   // The admin sees the question, the score the AI gave and who disagreed. The plan is read without
   // the expected points: they are not needed here and stay out of every response.
   const [reports, plans, users] = await Promise.all([
      Report.find({ _id: { $in: page.map((d) => d.reportId) } })
         .select(
            'questionResults.questionId questionResults.score questionResults.feedback',
         )
         .lean(),
      Plan.find({ sessionId: { $in: page.map((d) => d.sessionId) } })
         .select('sessionId questions.id questions.topic questions.question')
         .lean(),
      User.find({ _id: { $in: page.map((d) => d.userId) } })
         .select('name email')
         .lean(),
   ]);
   const reportById = new Map(reports.map((r) => [r._id.toString(), r]));
   const planBySession = new Map(plans.map((p) => [p.sessionId.toString(), p]));
   const userById = new Map(users.map((u) => [u._id.toString(), u]));

   return {
      items: page.map((d) => {
         const result = reportById
            .get(d.reportId.toString())
            ?.questionResults.find((r) => r.questionId === d.questionId);
         const question = planBySession
            .get(d.sessionId.toString())
            ?.questions.find((q) => q.id === d.questionId);
         const user = userById.get(d.userId.toString());

         return {
            id: d._id.toString(),
            status: d.status,
            createdAt: d.createdAt,
            sessionId: d.sessionId.toString(),
            questionId: d.questionId,
            question: question?.question ?? null,
            topic: question?.topic ?? null,
            score: result?.score ?? null,
            feedback: result?.feedback ?? null,
            comment: d.comment,
            user: user ? { name: user.name, email: user.email } : null,
         };
      }),
      nextCursor:
         rows.length > limit ? page[page.length - 1]._id.toString() : null,
   };
}
