type Bar = { key: string; value: number | null; title: string };

// Simple vertical bars scaled to `max` (no chart library). The numbers are also in a table for
// screen readers.
export function Bars({
   label,
   bars,
   max,
   unit,
   first,
   last,
}: {
   label: string;
   bars: Bar[];
   max: number;
   unit: string;
   first: string;
   last: string;
}) {
   const showValues = bars.length <= 12;

   return (
      <figure className="space-y-2">
         <div
            role="img"
            aria-label={`${label}, ${bars.length} sessions, from ${first} to ${last}`}
            className="flex h-40 items-end gap-1 pt-4"
         >
            {bars.map((b) => (
               <div
                  key={b.key}
                  title={b.title}
                  className="flex h-full min-w-1 flex-1 flex-col items-center justify-end gap-1"
               >
                  {/* With many bars there is no room for numbers; the title and the table still have them. */}
                  {showValues && b.value !== null ? (
                     <span className="text-[10px] leading-none text-muted-foreground">
                        {b.value}
                     </span>
                  ) : null}
                  <div
                     className={`w-full rounded-t-sm ${b.value === null ? 'bg-muted' : 'bg-primary'}`}
                     style={{
                        height:
                           b.value === null
                              ? '2px'
                              : `${Math.max(4, Math.min(100, (b.value / max) * 100))}%`,
                     }}
                  />
               </div>
            ))}
         </div>
         <figcaption className="flex justify-between text-xs text-muted-foreground">
            <span>{first}</span>
            <span>
               Scale: 0 to {max} {unit}
            </span>
            <span>{last}</span>
         </figcaption>
         <table className="sr-only">
            <caption>{label}</caption>
            <thead>
               <tr>
                  <th>Session</th>
                  <th>Value</th>
               </tr>
            </thead>
            <tbody>
               {bars.map((b) => (
                  <tr key={b.key}>
                     <td>{b.title.split(':')[0]}</td>
                     <td>{b.value ?? 'none'}</td>
                  </tr>
               ))}
            </tbody>
         </table>
      </figure>
   );
}
