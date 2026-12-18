import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { TableCell, TableRow } from '@/components/ui/table';

type Props = { colSpan: number; children: ReactNode; icon?: LucideIcon };

/** The single row a table shows when it has nothing to list. */
export function TableEmptyRow({ colSpan, children, icon: Icon }: Props) {
   return (
      <TableRow className="hover:bg-transparent">
         <TableCell colSpan={colSpan} className="px-6 py-14">
            <div className="flex flex-col items-center gap-3 text-center">
               {Icon && (
                  <span className="flex size-11 items-center justify-center rounded-xl bg-muted text-muted-foreground ring-1 ring-border ring-inset">
                     <Icon className="size-5" strokeWidth={1.75} />
                  </span>
               )}
               <p className="max-w-sm text-sm text-pretty whitespace-normal text-muted-foreground">
                  {children}
               </p>
            </div>
         </TableCell>
      </TableRow>
   );
}
