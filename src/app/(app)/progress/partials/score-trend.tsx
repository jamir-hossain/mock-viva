type Point = { key: string; value: number; label: string };

const W = 640;
const H = 220;
const PAD = { top: 12, right: 12, bottom: 24, left: 32 };

// Score trend as an inline SVG line (no chart library). The numbers are also in a table for
// screen readers. Colours come from tokens, so it follows light and dark mode.
export function ScoreTrend({
   points,
   first,
   last,
}: {
   points: Point[];
   first: string;
   last: string;
}) {
   const innerW = W - PAD.left - PAD.right;
   const innerH = H - PAD.top - PAD.bottom;
   const x = (i: number) =>
      PAD.left +
      (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
   const y = (v: number) =>
      PAD.top + innerH - (Math.max(0, Math.min(100, v)) / 100) * innerH;

   const line = points
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i)},${y(p.value)}`)
      .join(' ');
   const area = `${line} L${x(points.length - 1)},${PAD.top + innerH} L${x(0)},${PAD.top + innerH} Z`;
   const showDots = points.length <= 20;

   return (
      <figure className="space-y-2">
         <svg
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label={`Overall score per session, ${points.length} sessions, from ${first} to ${last}`}
            className="h-auto w-full"
         >
            {[0, 25, 50, 75, 100].map((t) => (
               <g key={t}>
                  <line
                     x1={PAD.left}
                     x2={W - PAD.right}
                     y1={y(t)}
                     y2={y(t)}
                     className="stroke-border"
                     strokeWidth={1}
                     strokeDasharray={t === 0 ? undefined : '3 4'}
                  />
                  <text
                     x={PAD.left - 6}
                     y={y(t) + 4}
                     textAnchor="end"
                     className="fill-muted-foreground"
                     fontSize={11}
                  >
                     {t}
                  </text>
               </g>
            ))}
            {points.length > 1 ? (
               <path d={area} className="fill-primary/10" />
            ) : null}
            {points.length > 1 ? (
               <path
                  d={line}
                  fill="none"
                  className="stroke-primary"
                  strokeWidth={2.5}
                  strokeLinejoin="round"
                  strokeLinecap="round"
               />
            ) : null}
            {showDots
               ? points.map((p, i) => (
                    <circle
                       key={p.key}
                       cx={x(i)}
                       cy={y(p.value)}
                       r={4}
                       className="fill-card stroke-primary"
                       strokeWidth={2.5}
                    >
                       <title>{p.label}</title>
                    </circle>
                 ))
               : null}
         </svg>
         <figcaption className="flex justify-between text-xs text-muted-foreground">
            <span>{first}</span>
            <span>{last}</span>
         </figcaption>
         <table className="sr-only">
            <caption>Overall score per session</caption>
            <thead>
               <tr>
                  <th>Session</th>
                  <th>Score</th>
               </tr>
            </thead>
            <tbody>
               {points.map((p) => (
                  <tr key={p.key}>
                     <td>{p.label.split(':')[0]}</td>
                     <td>{p.value}</td>
                  </tr>
               ))}
            </tbody>
         </table>
      </figure>
   );
}
