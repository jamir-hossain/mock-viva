// The usage period is one month long and starts at `periodStart`. If whole months have passed,
// this returns the start of the period that contains `now`.
export function currentPeriodStart(periodStart: Date, now: Date): Date {
   const start = new Date(periodStart);
   while (true) {
      const next = new Date(start);
      next.setMonth(next.getMonth() + 1);
      if (next > now) return start;
      start.setTime(next.getTime());
   }
}
