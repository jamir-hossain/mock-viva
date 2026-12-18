import { connectDb } from '@/lib/db';
import { ApiError } from '@/lib/errors';
import type { UpdateDisputeInput } from '@/lib/validation/disputes';
import { Dispute } from '@/models/dispute';

export async function updateDispute(
   disputeId: string,
   input: UpdateDisputeInput,
) {
   await connectDb();
   const dispute = await Dispute.findByIdAndUpdate(
      disputeId,
      { $set: { status: input.status } },
      { returnDocument: 'after' },
   );

   if (!dispute) throw new ApiError(404, 'NOT_FOUND', 'Dispute not found');

   return { id: dispute._id.toString(), status: dispute.status };
}
