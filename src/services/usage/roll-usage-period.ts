import { User, type UserDoc } from '@/models/user';
import { currentPeriodStart } from './current-period';

type UsageUser = Pick<UserDoc, 'periodStart' | 'secondsUsedThisPeriod'> & {
   _id: unknown;
};

// Resets usage when a month has passed. Checked whenever usage is read, so no cron is needed.
// The update only matches if periodStart is still the old value, so two requests cannot both reset.
// Updates `user` in memory too, and returns true if a reset happened.
export async function rollUsagePeriodIfNeeded(
   user: UsageUser,
   now = new Date(),
): Promise<boolean> {
   const start = currentPeriodStart(user.periodStart, now);

   if (start.getTime() === user.periodStart.getTime()) return false;

   await User.updateOne(
      { _id: user._id, periodStart: user.periodStart },
      { $set: { periodStart: start, secondsUsedThisPeriod: 0 } },
   );
   user.periodStart = start;
   user.secondsUsedThisPeriod = 0;

   return true;
}
