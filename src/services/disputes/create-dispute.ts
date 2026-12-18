import { connectDb } from '@/lib/db';
import { ApiError } from '@/lib/errors';
import { assertObjectId } from '@/lib/object-id';
import type { CreateDisputeInput } from '@/lib/validation/disputes';
import { Dispute } from '@/models/dispute';
import { Report } from '@/models/report';

const DUPLICATE_KEY = 11000;

export async function createDispute(
   userId: string,
   reportId: string,
   input: CreateDisputeInput,
) {
   assertObjectId(reportId, 'Report');
   await connectDb();
   // Ownership is part of the query: someone else's report is simply "not found".
   const report = await Report.findOne({ _id: reportId, userId }).select(
      'sessionId questionResults.questionId questionResults.asked',
   );

   if (!report) throw new ApiError(404, 'NOT_FOUND', 'Report not found');

   // Only a question that was asked has a score to challenge.
   const scored = report.questionResults.some(
      (r) => r.questionId === input.questionId && r.asked,
   );

   if (!scored) {
      throw new ApiError(
         400,
         'VALIDATION_ERROR',
         'That question has no score',
         {
            questionId: 'Not a scored question',
         },
      );
   }

   try {
      const dispute = await Dispute.create({
         reportId: report._id,
         sessionId: report.sessionId,
         userId,
         questionId: input.questionId,
         comment: input.comment,
      });

      return { id: dispute._id.toString(), status: dispute.status };
   } catch (err) {
      // The unique index also catches two simultaneous requests.
      if ((err as { code?: number }).code === DUPLICATE_KEY) {
         throw new ApiError(
            409,
            'INVALID_STATUS',
            'You already flagged this question',
         );
      }

      throw err;
   }
}
