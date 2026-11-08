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
  return (
    <figure className="space-y-2">
      <div
        role="img"
        aria-label={`${label}, ${bars.length} sessions, from ${first} to ${last}`}
        className="flex h-32 items-end gap-1"
      >
        {bars.map((b) => (
          <div
            key={b.key}
            title={b.title}
            className={`min-w-1 flex-1 rounded-t-sm ${b.value === null ? "bg-foreground/10" : "bg-foreground/70"}`}
            style={{
              height:
                b.value === null
                  ? "2px"
                  : `${Math.max(4, Math.min(100, (b.value / max) * 100))}%`,
            }}
          />
        ))}
      </div>
      <figcaption className="flex justify-between text-xs text-foreground/60">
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
              <td>{b.title.split(":")[0]}</td>
              <td>{b.value ?? "none"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
