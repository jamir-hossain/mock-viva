import { Card } from "@/components/ui/feedback";

// One figure on the admin pages.
export function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <li>
      <Card className="h-full p-4">
        <p className="text-xs text-foreground/60">{label}</p>
        <p className="text-2xl font-semibold">{value}</p>
        {hint ? <p className="text-xs text-foreground/60">{hint}</p> : null}
      </Card>
    </li>
  );
}
