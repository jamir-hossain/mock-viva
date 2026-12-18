import { Suspense } from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { ChevronRight, Clock, Mic } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { StatusBadge } from '@/components/status-badge';
import { TableEmptyRow } from '@/components/table/table-empty-row';
import { TableFilter } from '@/components/table/table-filter';
import { TableFooter } from '@/components/table/table-footer';
import { TableHeader } from '@/components/table/table-header';
import { Card, CardContent } from '@/components/ui/card';
import { PageSkeleton } from '@/components/ui/feedback';
import { LinkButton } from '@/components/ui/link-button';
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table';
import { formatDate } from '@/lib/format-date';
import { getPageUser } from '@/lib/page-auth';
import { parseListParams, TABLE_PAGE_SIZES } from '@/lib/pagination';
import { LANGUAGE_LABEL, MODE_LABEL, minutes } from '@/lib/session-labels';
import { cn } from '@/lib/utils';
import {
   HISTORY_FILTER_KEY,
   HISTORY_MODE_PARAM,
   listSessionsPage,
   parseHistoryMode,
   type HistoryMode,
} from '@/services/sessions/list-sessions-page';

export const metadata: Metadata = { title: 'History · MockTalk' };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function HistoryPage({
   searchParams,
}: {
   searchParams: SearchParams;
}) {
   return (
      <>
         <PageHeader
            title="History"
            description="Every practice call and its report."
            actions={
               <LinkButton href="/sessions/new" className="h-10 gap-2 px-4">
                  <Mic className="size-4" />
                  New session
               </LinkButton>
            }
         />
         <Suspense fallback={<PageSkeleton />}>
            <HistoryContent searchParams={searchParams} />
         </Suspense>
      </>
   );
}

async function HistoryContent({
   searchParams,
}: {
   searchParams: SearchParams;
}) {
   const user = await getPageUser();
   const raw = await searchParams;
   const params = parseListParams(raw, HISTORY_FILTER_KEY);
   const mode = parseHistoryMode(raw);
   const sessions = await listSessionsPage(user.id, params, '/history', {
      mode,
   });

   const filtered = Boolean(mode || params.search);
   const emptyText = filtered
      ? 'No sessions match this filter.'
      : 'No sessions yet. Start a practice call to see it here.';

   return (
      <div className="space-y-4">
         <ModeTabs active={mode} raw={raw} />

         <Card className="py-0">
            <TableFilter
               data={sessions}
               title="Sessions"
               globalSearch
               tablePageSizes={TABLE_PAGE_SIZES}
               filterKey={HISTORY_FILTER_KEY}
            />

            <CardContent className="p-0">
               {/* Phones: one card per session. */}
               <ul className="divide-y border-t md:hidden">
                  {sessions.data.length === 0 ? (
                     <li className="flex flex-col items-center gap-2 px-6 py-12 text-center text-sm text-muted-foreground">
                        <Clock className="size-6" strokeWidth={1.75} />
                        {emptyText}
                     </li>
                  ) : null}
                  {sessions.data.map((s) => (
                     <li key={s.id}>
                        <Link
                           href={`/sessions/${s.id}`}
                           className="flex min-h-14 items-center justify-between gap-3 px-5 py-3.5 active:bg-muted/60"
                        >
                           <span className="min-w-0">
                              <span className="block text-[15px] font-semibold">
                                 {MODE_LABEL[s.mode]} ·{' '}
                                 {LANGUAGE_LABEL[s.language]} ·{' '}
                                 {minutes(s.durationSec)}
                              </span>
                              {s.materialTitles.length > 0 ? (
                                 <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">
                                    {s.materialTitles.join(', ')}
                                 </span>
                              ) : null}
                              <span className="mt-1.5 flex items-center gap-2 text-[13px] text-muted-foreground">
                                 <StatusBadge status={s.status} />
                                 {formatDate(s.createdAt, 'date')}
                              </span>
                           </span>
                           <span className="flex shrink-0 items-center gap-1">
                              <span className="text-2xl font-bold text-primary">
                                 {s.overallScore ?? '–'}
                              </span>
                              <ChevronRight className="size-5 text-muted-foreground" />
                           </span>
                        </Link>
                     </li>
                  ))}
               </ul>

               {/* Tablet and desktop: the table. */}
               <div className="hidden md:block">
                  <Table>
                     <TableHeader
                        columns={[
                           { label: 'Session', className: 'px-6 py-3' },
                           { label: 'Material', className: 'px-6 py-3' },
                           { label: 'Date', className: 'px-6 py-3' },
                           { label: 'Status', className: 'px-6 py-3' },
                           { label: 'Score', className: 'px-6 py-3' },
                           { label: 'Action', className: 'px-6 py-3 text-end' },
                        ]}
                     />
                     <TableBody>
                        {sessions.data.length === 0 && (
                           <TableEmptyRow colSpan={6} icon={Clock}>
                              {emptyText}
                           </TableEmptyRow>
                        )}
                        {sessions.data.map((s) => (
                           <TableRow key={s.id}>
                              <TableCell className="px-6 py-4 font-semibold">
                                 {MODE_LABEL[s.mode]} ·{' '}
                                 {LANGUAGE_LABEL[s.language]} ·{' '}
                                 {minutes(s.durationSec)}
                              </TableCell>
                              <TableCell className="max-w-56 truncate px-6 py-4 text-muted-foreground">
                                 {s.materialTitles.join(', ') || '–'}
                              </TableCell>
                              <TableCell className="px-6 py-4 text-muted-foreground">
                                 {formatDate(s.createdAt)}
                              </TableCell>
                              <TableCell className="px-6 py-4">
                                 <StatusBadge status={s.status} />
                              </TableCell>
                              <TableCell className="px-6 py-4 font-bold text-primary">
                                 {s.overallScore ?? '–'}
                              </TableCell>
                              <TableCell className="px-6 py-4">
                                 <div className="flex justify-end">
                                    <LinkButton
                                       href={`/sessions/${s.id}`}
                                       variant="outline"
                                       size="sm"
                                    >
                                       View
                                    </LinkButton>
                                 </div>
                              </TableCell>
                           </TableRow>
                        ))}
                     </TableBody>
                  </Table>
               </div>
            </CardContent>

            <TableFooter
               paginationInfo={sessions}
               paginationKey={HISTORY_FILTER_KEY}
            />
         </Card>
      </div>
   );
}

const MODE_TABS: { label: string; value: HistoryMode | undefined }[] = [
   { label: 'All', value: undefined },
   { label: 'Viva', value: 'viva' },
   { label: 'Interview', value: 'interview' },
];

// Segmented control. Plain links: choosing a mode keeps the search and page size and goes back to page 1.
function ModeTabs({
   active,
   raw,
}: {
   active: HistoryMode | undefined;
   raw: Record<string, string | string[] | undefined>;
}) {
   const href = (value: HistoryMode | undefined) => {
      const q = new URLSearchParams();
      for (const key of ['search', 'per_page']) {
         const v = raw[`${HISTORY_FILTER_KEY}_${key}`];
         const first = Array.isArray(v) ? v[0] : v;

         if (first) q.set(`${HISTORY_FILTER_KEY}_${key}`, first);
      }
      if (value) q.set(HISTORY_MODE_PARAM, value);
      const text = q.toString();

      return text ? `/history?${text}` : '/history';
   };

   return (
      <nav
         aria-label="Filter by mode"
         className="inline-flex w-full gap-1 rounded-xl bg-muted p-1 sm:w-auto"
      >
         {MODE_TABS.map((tab) => (
            <Link
               key={tab.label}
               href={href(tab.value)}
               aria-current={active === tab.value ? 'page' : undefined}
               className={cn(
                  'flex h-10 flex-1 items-center justify-center rounded-lg px-5 text-sm font-semibold transition-colors sm:flex-none',
                  active === tab.value
                     ? 'bg-card text-foreground shadow-sm'
                     : 'text-muted-foreground hover:text-foreground',
               )}
            >
               {tab.label}
            </Link>
         ))}
      </nav>
   );
}
