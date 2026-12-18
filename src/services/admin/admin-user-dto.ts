import type { UserDoc } from '@/models/user';
import { currentPeriodStart } from '@/services/usage/current-period';

type UserLike = UserDoc & { _id: { toString(): string } };

// Explicit field list so passwordHash can never leak.
export function toAdminUserDto(user: UserLike, now = new Date()) {
   // Usage is reset lazily when a user next acts, so a stale period must read as 0 here.
   const periodIsCurrent =
      currentPeriodStart(user.periodStart, now).getTime() ===
      user.periodStart.getTime();

   return {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      avatar: user.avatar ?? null,
      role: user.role,
      isDisabled: user.isDisabled,
      minutesUsed: periodIsCurrent
         ? Math.ceil(user.secondsUsedThisPeriod / 60)
         : 0,
      allowance: user.monthlyMinuteAllowance,
   };
}
export type AdminUserDto = ReturnType<typeof toAdminUserDto>;
