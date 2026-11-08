import { STATUS_LABEL } from "@/lib/session-labels";

const TONE: Record<string, string> = {
  completed: "bg-green-600/15 text-green-800 dark:text-green-300",
  failed: "bg-red-600/15 text-red-800 dark:text-red-300",
  live: "bg-blue-600/15 text-blue-800 dark:text-blue-300",
  evaluating: "bg-blue-600/15 text-blue-800 dark:text-blue-300",
};

export function StatusBadge({ status }: { status: string }) {
  const tone = TONE[status] ?? "bg-foreground/10 text-foreground/80";
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}
