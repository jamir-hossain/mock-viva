import { ApiError } from '@/lib/errors';
import { connectDb } from '@/lib/db';
import { User } from '@/models/user';
import { rollUsagePeriodIfNeeded } from '@/services/usage/roll-usage-period';
import { toUserDto } from './user-dto';

export async function getMe(userId: string) {
   await connectDb();
   const user = await User.findById(userId);

   if (!user) throw new ApiError(404, 'NOT_FOUND', 'User not found');
   await rollUsagePeriodIfNeeded(user);

   return toUserDto(user);
}
