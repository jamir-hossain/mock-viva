import { Suspense } from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { PageHeader } from '@/components/page-header';
import { TableFilter } from '@/components/table/table-filter';
import { TableFooter } from '@/components/table/table-footer';
import { Card } from '@/components/ui/card';
import { EmptyState, PageSkeleton } from '@/components/ui/feedback';
import { formatDate } from '@/lib/format-date';
import { getPageAdmin } from '@/lib/page-auth';
import { parseListParams, TABLE_PAGE_SIZES } from '@/lib/pagination';
import { listDisputesQuerySchema } from '@/lib/validation/disputes';
import {
   DISPUTES_FILTER_KEY,
   listDisputesPage,
} from '@/services/admin/list-disputes-page';
import { DisputeBadge } from '../badges';
import { DisputeActions } from '../dispute-actions';

export const metadata: Metadata = { title: 'Disputes · MockTalk Admin' };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const FILTERS = [
   { value: 'open', label: 'Open' },
   { value: 'reviewed', label: 'Resolved' },
] as const;

export default function DisputesPage({
   searchParams,
}: {
   searchParams: SearchParams;
}) {
   return (
      <>
         <PageHeader
            title="Score disputes"
            description="Scores that students asked you to look at again."
         />
         <Suspense fallback={<PageSkeleton />}>
            <DisputesContent searchParams={searchParams} />
         </Suspense>
      </>
   );
}

async function DisputesContent({
   searchParams,
}: {
   searchParams: SearchParams;
}) {
   await getPageAdmin();
   const raw = await searchParams;
   const statusParam = Array.isArray(raw.status) ? raw.status[0] : raw.status;
   const parsed = listDisputesQuerySchema.shape.status.safeParse(statusParam);
   const current = parsed.success && parsed.data ? parsed.data : 'open';
   const params = parseListParams(raw, DISPUTES_FILTER_KEY);
   const disputes = await listDisputesPage(params, '/admin/disputes', {
      status: current,
   });

   // The status switch keeps the search and page size and goes back to page 1.
   const filterHref = (status: string) => {
      const q = new URLSearchParams();

      if (status !== 'open') q.set('status', status);
      if (params.search) q.set(`${DISPUTES_FILTER_KEY}_search`, params.search);
      q.set(`${DISPUTES_FILTER_KEY}_per_page`, String(params.perPage));

      return `/admin/disputes?${q}`;
   };

   return (
      <div className="space-y-4">
         <nav aria-label="Filter by status" className="flex gap-2 text-sm">
            {FILTERS.map((f) => (
               <Link
                  key={f.value}
                  href={filterHref(f.value)}
                  aria-current={f.value === current ? 'page' : undefined}
                  className={`inline-flex h-11 items-center rounded-full border px-4 font-semibold md:h-9 ${f.value === current ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-muted'}`}
               >
                  {f.label}
               </Link>
            ))}
         </nav>

         <Card className="gap-0 py-0">
            <TableFilter
               data={disputes}
               title="Disputes"
               globalSearch
               tablePageSizes={TABLE_PAGE_SIZES}
               filterKey={DISPUTES_FILTER_KEY}
            />

            {disputes.data.length === 0 ? (
               <div className="px-4 pb-4 md:px-6 md:pb-6">
                  <EmptyState
                     title={`No ${current === 'open' ? 'open' : 'resolved'} disputes`}
                  >
                     {params.search
                        ? 'Nothing matches your search.'
                        : 'Students can flag a question score from their report.'}
                  </EmptyState>
               </div>
            ) : (
               <ul className="divide-y border-t">
                  {disputes.data.map((d) => (
                     <li key={d.id} className="space-y-3 p-4 md:p-6">
                        <div className="flex items-start justify-between gap-3">
                           <div className="min-w-0">
                              <p className="text-[15px] font-semibold">
                                 {d.user ? d.user.name : 'Deleted user'}
                              </p>
                              <p className="text-[13px] text-muted-foreground">
                                 {d.user ? `${d.user.email} · ` : ''}
                                 {formatDate(d.createdAt, 'date')}
                              </p>
                           </div>
                           <DisputeBadge status={d.status} />
                        </div>
                        <div className="rounded-xl bg-muted p-3 text-sm">
                           <p className="font-medium">
                              {d.question ?? 'Question no longer available'}
                           </p>
                           <p className="mt-1 text-xs text-muted-foreground">
                              {d.topic ? `${d.topic} · ` : ''}AI score{' '}
                              <span className="font-semibold text-foreground">
                                 {d.score ?? '?'}/10
                              </span>
                           </p>
                           {d.feedback ? (
                              <p className="mt-2 text-muted-foreground">
                                 <span className="font-medium text-foreground">
                                    AI feedback:
                                 </span>{' '}
                                 {d.feedback}
                              </p>
                           ) : null}
                        </div>
                        <p className="text-sm">
                           <span className="font-medium">Student says:</span>{' '}
                           {d.comment}
                        </p>
                        <div className="md:flex md:justify-end">
                           <DisputeActions id={d.id} status={d.status} />
                        </div>
                     </li>
                  ))}
               </ul>
            )}

            <TableFooter
               paginationInfo={disputes}
               paginationKey={DISPUTES_FILTER_KEY}
            />
         </Card>
      </div>
   );
}
