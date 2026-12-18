'use client';

import { ChevronsUpDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { useTableQuery } from './use-table-query';

type Props = {
   className?: string;
   pageSizeKey?: string;
   pageData: Pagination<unknown>;
   dropdownList: number[];
   routeUrl?: string;
};

export function TablePageSize({
   pageData,
   dropdownList,
   className,
   routeUrl,
   pageSizeKey,
}: Props) {
   const { navigate } = useTableQuery(routeUrl);
   const perPageParam = pageSizeKey ? `${pageSizeKey}_per_page` : 'per_page';
   const pageParam = pageSizeKey ? `${pageSizeKey}_page` : 'page';

   return (
      <div className={cn('relative h-10', className)}>
         <ChevronsUpDown className="pointer-events-none absolute top-1/2 right-3 z-10 size-3 -translate-y-1/2 text-muted-foreground" />
         <DropdownMenu>
            <DropdownMenuTrigger
               render={
                  <Button
                     type="button"
                     variant="outline"
                     aria-label="Rows per page"
                     className="h-10 w-[72px] justify-start rounded-lg font-normal tabular-nums"
                  />
               }
            >
               {pageData.per_page}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-[72px]">
               {dropdownList.map((size) => (
                  <DropdownMenuItem
                     key={size}
                     // A new page size changes what "page 3" means, so go back to page 1.
                     onClick={() =>
                        navigate({ [perPageParam]: size, [pageParam]: null })
                     }
                     className={cn(
                        'justify-center tabular-nums',
                        pageData.per_page === size && 'bg-muted font-semibold',
                     )}
                  >
                     {size}
                  </DropdownMenuItem>
               ))}
            </DropdownMenuContent>
         </DropdownMenu>
      </div>
   );
}
