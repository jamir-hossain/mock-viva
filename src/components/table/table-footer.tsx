'use client';

import {
   ChevronLeft,
   ChevronRight,
   ChevronsLeft,
   ChevronsRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { getQueryParams } from '@/lib/route';
import { cn } from '@/lib/utils';
import { useTableQuery } from './use-table-query';

type Props = {
   className?: string;
   /** Must match the filterKey given to <TableFilter>. */
   paginationKey?: string;
   /** Defaults to the current path. */
   routeUrl?: string;
   paginationInfo: Pagination<unknown>;
};

export function TableFooter({
   className,
   paginationKey,
   routeUrl,
   paginationInfo,
}: Props) {
   const {
      current_page,
      last_page,
      first_page_url,
      last_page_url,
      next_page_url,
      prev_page_url,
      from,
      to,
      total,
   } = paginationInfo;
   const { navigate } = useTableQuery(routeUrl);
   const pageKey = paginationKey ? `${paginationKey}_page` : 'page';
   const pages = Array.from(
      { length: Math.max(1, last_page) },
      (_, i) => i + 1,
   );

   const gotoPage = (page: number) => navigate({ [pageKey]: page });
   // The pagination URLs from the service carry the page number; read it from there.
   const gotoUrl = (url: string) =>
      gotoPage(Number(getQueryParams(url)[pageKey] ?? 1));

   const iconButton = (
      label: string,
      url: string | null,
      icon: React.ReactNode,
   ) => (
      <Button
         size="icon"
         variant="outline"
         aria-label={label}
         title={label}
         disabled={!url}
         onClick={() => url && gotoUrl(url)}
         className="size-8 rounded-lg"
      >
         {icon}
      </Button>
   );

   return (
      <div
         className={cn(
            'border-t border-border bg-muted/30 p-4 sm:p-6',
            className,
         )}
      >
         <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-center text-sm text-muted-foreground tabular-nums sm:text-left">
               Showing <b className="text-foreground">{from ?? 0}</b>–
               <b className="text-foreground">{to ?? 0}</b> of{' '}
               <b className="text-foreground">{total}</b> entries
            </div>

            <div className="flex items-center justify-center gap-1.5">
               {iconButton(
                  'First page',
                  prev_page_url && first_page_url,
                  <ChevronsLeft />,
               )}
               {iconButton('Previous page', prev_page_url, <ChevronLeft />)}

               <div className="mx-1.5 flex items-center gap-1.5 text-sm">
                  <span className="hidden text-muted-foreground sm:inline">
                     Page
                  </span>
                  <DropdownMenu>
                     <DropdownMenuTrigger
                        render={
                           <Button
                              variant="outline"
                              aria-label="Select page"
                              className="h-8 min-w-11 rounded-lg px-2 font-semibold tabular-nums"
                           />
                        }
                     >
                        {current_page}
                     </DropdownMenuTrigger>
                     <DropdownMenuContent
                        align="center"
                        className="max-h-[200px] min-w-16 overflow-y-auto"
                     >
                        {pages.map((p) => (
                           <DropdownMenuItem
                              key={p}
                              onClick={() => gotoPage(p)}
                              className={cn(
                                 'justify-center font-medium',
                                 p === current_page && 'bg-muted',
                              )}
                           >
                              {p}
                           </DropdownMenuItem>
                        ))}
                     </DropdownMenuContent>
                  </DropdownMenu>
                  <span className="text-muted-foreground tabular-nums">
                     of {last_page}
                  </span>
               </div>

               {iconButton('Next page', next_page_url, <ChevronRight />)}
               {iconButton(
                  'Last page',
                  next_page_url && last_page_url,
                  <ChevronsRight />,
               )}
            </div>
         </div>
      </div>
   );
}
