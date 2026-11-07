// Week 5 adds the monthly period reset; until then the period never rolls over.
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
