import {
   TableHead,
   TableHeader as TableHeaderComponent,
   TableRow,
} from '@/components/ui/table';
import type { ReactNode } from 'react';

type Props = { columns: { label: ReactNode; className?: string }[] };

// Server-safe: no hooks, so a Server Component page can render it directly.
export function TableHeader({ columns }: Props) {
   return (
      <TableHeaderComponent>
         <TableRow className="bg-muted/60">
            {columns.map(({ label, className }, index) => (
               <TableHead key={index} className={className}>
                  {label}
               </TableHead>
            ))}
         </TableRow>
      </TableHeaderComponent>
   );
}
