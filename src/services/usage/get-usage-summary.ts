// Pure calculation. Callers run rollUsagePeriodIfNeeded() first so a finished period is not counted.
export function getUsageSummary(user: {
   monthlyMinuteAllowance: number;
   secondsUsedThisPeriod: number;
   periodStart: Date;
}) {
   const minutesLeft = Math.max(
      0,
      Math.floor(user.monthlyMinuteAllowance - user.secondsUsedThisPeriod / 60),
   );
   const periodEndsAt = new Date(user.periodStart);
   periodEndsAt.setMonth(periodEndsAt.getMonth() + 1);

   return { minutesLeft, periodEndsAt };
}
