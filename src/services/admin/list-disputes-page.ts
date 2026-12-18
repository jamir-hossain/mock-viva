import { connectDb } from '@/lib/db';
import {
   buildPagination,
   escapeRegex,
   resolvePage,
   type ListParams,
} from '@/lib/pagination';
import { Dispute } from '@/models/dispute';
import { Plan } from '@/models/plan';
import { Report } from '@/models/report';
import { User } from '@/models/user';

export const DISPUTES_FILTER_KEY = 'disputes';

// Score disputes (offset pages), optionally only one status. Search matches the student's comment,
// name or email. The cursor version in list-disputes.ts stays for the API.
export async function listDisputesPage(
   params: ListParams,
   path: string,
   { status }: { status?: AdminDisputeStatus } = {},
): Promise<Pagination<AdminDisputeRowDto>> {
   await connectDb();

   let searchFilter = {};

   if (params.search) {
      const re = { $regex: escapeRegex(params.search), $options: 'i' };
      const matches = await User.find({ $or: [{ name: re }, { email: re }] })
         .select('_id')
         .lean();
      searchFilter = {
         $or: [{ comment: re }, { userId: { $in: matches.map((u) => u._id) } }],
      };
   }
   const filter = { ...(status ? { status } : {}), ...searchFilter };

   const total = await Dispute.countDocuments(filter);
   const { currentPage, lastPage, skip } = resolvePage(
      total,
      params.page,
      params.perPage,
   );
   const rows = await Dispute.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(params.perPage)
      .lean();

   // The plan is read without the expected points: they stay out of every response.
   const [reports, plans, users] = rows.length
      ? await Promise.all([
           Report.find({ _id: { $in: rows.map((d) => d.reportId) } })
              .select(
                 'questionResults.questionId questionResults.score questionResults.feedback',
              )
              .lean(),
           Plan.find({ sessionId: { $in: rows.map((d) => d.sessionId) } })
              .select(
                 'sessionId questions.id questions.topic questions.question',
              )
              .lean(),
           User.find({ _id: { $in: rows.map((d) => d.userId) } })
              .select('name email')
              .lean(),
        ])
      : [[], [], []];
   const reportById = new Map(reports.map((r) => [r._id.toString(), r]));
   const planBySession = new Map(plans.map((p) => [p.sessionId.toString(), p]));
   const userById = new Map(users.map((u) => [u._id.toString(), u]));

   const data: AdminDisputeRowDto[] = rows.map((d) => {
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
         createdAt: new Date(d.createdAt).toISOString(),
         sessionId: d.sessionId.toString(),
         questionId: d.questionId,
         question: question?.question ?? null,
         topic: question?.topic ?? null,
         score: result?.score ?? null,
         feedback: result?.feedback ?? null,
         comment: d.comment,
         user: user ? { name: user.name, email: user.email } : null,
      };
   });

   return buildPagination({
      data,
      total,
      perPage: params.perPage,
      path,
      filterKey: DISPUTES_FILTER_KEY,
      currentPage,
      lastPage,
      params,
   });
}
