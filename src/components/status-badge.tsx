import { STATUS_LABEL } from '@/lib/session-labels';

const TONE: Record<string, string> = {
   completed: 'bg-ok-bg text-ok',
   failed: 'bg-bad-bg text-destructive',
   live: 'bg-soft text-soft-foreground',
   planning: 'bg-warn-bg text-warn',
   evaluating: 'bg-warn-bg text-warn',
};

export function StatusBadge({ status }: { status: string }) {
   const tone = TONE[status] ?? 'bg-muted text-muted-foreground';

   return (
      <span
         className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${tone}`}
      >
         {STATUS_LABEL[status] ?? status}
      </span>
   );
}
