'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { SearchInput } from './search-input';
import { TablePageSize } from './table-page-size';
import { useTableQuery } from './use-table-query';

type Props = {
   data: Pagination<unknown>;
   title: string;
   Icon?: ReactNode;
   /** Slot for action buttons, e.g. "Add examiner". */
   component?: ReactNode;
   /** Prefix of the URL params: "users" gives users_search, users_page, users_per_page. */
   filterKey?: string;
   globalSearch: boolean;
   tablePageSizes: number[];
   /** Defaults to the current path. */
   routeUrl?: string;
   className?: string;
};

export function TableFilter({
   Icon,
   data,
   title,
   component,
   filterKey,
   globalSearch,
   tablePageSizes,
   routeUrl,
   className,
}: Props) {
   const { navigate, params, isPending } = useTableQuery(routeUrl);
   const searchParam = filterKey ? `${filterKey}_search` : 'search';
   const pageParam = filterKey ? `${filterKey}_page` : 'page';

   return (
      <div
         aria-busy={isPending}
         className={cn(
            'flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between md:p-6',
            className,
         )}
      >
         <div className="flex min-w-0 items-center gap-3">
            {Icon && (
               <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted ring-1 ring-border ring-inset">
                  {Icon}
               </div>
            )}
            {title && (
               <p className="truncate text-base font-semibold">{title}</p>
            )}
            {title && typeof data.total === 'number' && (
               <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground tabular-nums ring-1 ring-border ring-inset">
                  {data.total}
               </span>
            )}
         </div>
         <div className="flex w-full items-center gap-3 md:w-auto md:justify-end">
            {globalSearch && (
               <SearchInput
                  value={params[searchParam] ?? ''}
                  // A new search starts at page 1. `replace` keeps the Back button useful.
                  onChangeValue={(q) =>
                     navigate(
                        { [searchParam]: q, [pageParam]: null },
                        'replace',
                     )
                  }
                  className="flex-1 md:w-64 md:flex-none"
               />
            )}
            <TablePageSize
               routeUrl={routeUrl}
               pageData={data}
               dropdownList={tablePageSizes}
               pageSizeKey={filterKey}
            />
            {component}
         </div>
      </div>
   );
}
