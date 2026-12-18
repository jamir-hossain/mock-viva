type Day = { date: string; sessions: number };

// Sessions per day as plain bars: no chart library, and the numbers are also in a table for screen readers.
export function UsageChart({ days }: { days: Day[] }) {
   const max = Math.max(1, ...days.map((d) => d.sessions));
   const total = days.reduce((sum, d) => sum + d.sessions, 0);
   const first = days[0]?.date;
   const last = days[days.length - 1]?.date;

   return (
      <figure className="space-y-2">
         <div
            role="img"
            aria-label={`Sessions per day, ${total} in total, at most ${max} in one day`}
            className="flex h-28 items-end gap-0.5 md:h-32"
         >
            {days.map((d) => (
               <div
                  key={d.date}
                  title={`${d.date}: ${d.sessions} session${d.sessions === 1 ? '' : 's'}`}
                  className={`min-w-px flex-1 rounded-t-sm bg-primary ${d.sessions > 0 ? 'opacity-85' : 'opacity-25'}`}
                  style={{
                     height:
                        d.sessions > 0
                           ? `${Math.max(6, (d.sessions / max) * 100)}%`
                           : '3px',
                  }}
               />
            ))}
         </div>
         <figcaption className="flex justify-between text-xs text-muted-foreground">
            <span>{first}</span>
            <span>Most in one day: {max}</span>
            <span>{last}</span>
         </figcaption>
         <table className="sr-only">
            <caption>Sessions per day</caption>
            <thead>
               <tr>
                  <th>Date</th>
                  <th>Sessions</th>
               </tr>
            </thead>
            <tbody>
               {days.map((d) => (
                  <tr key={d.date}>
                     <td>{d.date}</td>
                     <td>{d.sessions}</td>
                  </tr>
               ))}
            </tbody>
         </table>
      </figure>
   );
}
