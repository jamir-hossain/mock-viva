import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** The card a table sits in when it has no TableFilter: edge, rounded corners, side gutters. */
export function TablePanel({
   children,
   className,
}: {
   children: ReactNode;
   className?: string;
}) {
   return (
      <div
         className={cn(
            'overflow-hidden rounded-xl border border-border bg-card [&_td]:py-3 [&_td:first-child]:pl-5 [&_td:last-child]:pr-5 [&_th:first-child]:pl-5 [&_th:last-child]:pr-5',
            className,
         )}
      >
         {children}
      </div>
   );
}
