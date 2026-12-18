import { Types } from 'mongoose';
import { ApiError } from '@/lib/errors';

// A malformed id gets the same 404 as someone else's document, so ids cannot be probed.
export function assertObjectId(id: string, what = 'Resource'): void {
   if (
      !Types.ObjectId.isValid(id) ||
      String(new Types.ObjectId(id)) !== id.toLowerCase()
   ) {
      throw new ApiError(404, 'NOT_FOUND', `${what} not found`);
   }
}
