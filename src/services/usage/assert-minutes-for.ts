import { connectDb } from '@/lib/db';
import { ApiError } from '@/lib/errors';
import { User } from '@/models/user';
import { rollUsagePeriodIfNeeded } from './roll-usage-period';

// Used by session creation and, later, by /start (the minutes are checked again there).
export async function assertMinutesFor(
   userId: string,
   durationSec: number,
): Promise<void> {
   await connectDb();
   const user = await User.findById(userId);

   if (!user) throw new ApiError(404, 'NOT_FOUND', 'User not found');

   await rollUsagePeriodIfNeeded(user);
   const secondsLeft =
      user.monthlyMinuteAllowance * 60 - user.secondsUsedThisPeriod;

   if (secondsLeft < durationSec) {
      throw new ApiError(
         402,
         'NO_MINUTES_LEFT',
         'Not enough minutes left for this session length',
      );
   }
}
