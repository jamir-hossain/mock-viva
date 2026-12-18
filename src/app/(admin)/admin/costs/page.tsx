import { Suspense } from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { Coins } from 'lucide-react';
import { PageHeader, StatCard } from '@/components/page-header';
import { TableEmptyRow } from '@/components/table/table-empty-row';
import { TableFilter } from '@/components/table/table-filter';
import { TableFooter } from '@/components/table/table-footer';
import { TableHeader } from '@/components/table/table-header';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, PageSkeleton } from '@/components/ui/feedback';
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table';
import { formatDate } from '@/lib/format-date';
import { formatUsd } from '@/lib/format-usd';
import { getPageAdmin } from '@/lib/page-auth';
import { parseListParams, TABLE_PAGE_SIZES } from '@/lib/pagination';
import {
   COSTS_FILTER_KEY,
   listCostsPage,
} from '@/services/admin/list-costs-page';

export const metadata: Metadata = { title: 'AI costs · MockTalk Admin' };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const RANGES = ['7', '30', '90', 'all'] as const;
const DAY_MS = 86_400_000;
const PART_LABEL: Record<string, string> = {
   plan: 'plan',
   voice: 'voice',
   evaluation: 'scoring',
};

export default function CostsPage({
   searchParams,
}: {
   searchParams: SearchParams;
}) {
   return (
      <>
         <PageHeader
            title="AI costs"
            description="What each conversation cost in AI services, in US dollars. Each part is stored when it happens, so later price changes do not rewrite history. The voice part is an estimate."
         />
         <Suspense fallback={<PageSkeleton />}>
            <CostsContent searchParams={searchParams} />
         </Suspense>
      </>
   );
}

// One part of a conversation's cost: "-" if it has not happened yet, "not priced" if the model has no
// known price.
function part(value: number | null, name: string, unpriced: string[]) {
   if (value !== null) return formatUsd(value);

   return unpriced.includes(name) ? 'not priced' : '-';
}

async function CostsContent({ searchParams }: { searchParams: SearchParams }) {
   await getPageAdmin();
   const raw = await searchParams;
   const daysParam = Array.isArray(raw.days) ? raw.days[0] : raw.days;
   const range = RANGES.find((r) => r === daysParam) ?? '30';
   const params = parseListParams(raw, COSTS_FILTER_KEY);
   const now = new Date();

   const { list, totals } = await listCostsPage(params, '/admin/costs', {
      from:
         range === 'all'
            ? undefined
            : new Date(now.getTime() - Number(range) * DAY_MS),
   });

   // Switching the range starts again at page 1 but keeps the search and page size.
   const rangeHref = (r: string) => {
      const q = new URLSearchParams();

      if (r !== '30') q.set('days', r);
      if (params.search) q.set(`${COSTS_FILTER_KEY}_search`, params.search);
      q.set(`${COSTS_FILTER_KEY}_per_page`, String(params.perPage));

      return `/admin/costs?${q}`;
   };

   return (
      <div className="space-y-4">
         <nav aria-label="Time range" className="flex flex-wrap gap-2 text-sm">
            {RANGES.map((r) => (
               <Link
                  key={r}
                  href={rangeHref(r)}
                  aria-current={r === range ? 'page' : undefined}
                  className={`inline-flex h-11 items-center rounded-full border px-4 font-semibold md:h-9 ${r === range ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-muted'}`}
               >
                  {r === 'all' ? 'All time' : `${r} days`}
               </Link>
            ))}
         </nav>

         <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
               label="Total AI cost"
               value={formatUsd(totals.totalUsd)}
               hint={`${totals.sessions} conversations`}
            />
            <StatCard
               label="Voice"
               value={formatUsd(totals.voiceUsd)}
               hint={`${totals.minutes} call minutes`}
            />
            <StatCard
               label="Question plans"
               value={formatUsd(totals.planUsd)}
            />
            <StatCard label="Scoring" value={formatUsd(totals.evaluationUsd)} />
         </div>
         {totals.unpricedSessions > 0 ? (
            <p role="status" className="text-sm text-muted-foreground">
               {totals.unpricedSessions} conversation
               {totals.unpricedSessions === 1 ? '' : 's'} used a model with no
               known price, so the totals are a little low. Add its price to
               .env (COST_*).
            </p>
         ) : null}

         <Card className="gap-0 py-0">
            <TableFilter
               data={list}
               title="Conversations"
               globalSearch
               tablePageSizes={TABLE_PAGE_SIZES}
               filterKey={COSTS_FILTER_KEY}
            />

            <CardContent className="hidden p-0 md:block">
               <Table>
                  <TableHeader
                     columns={[
                        { label: 'Student', className: 'px-6 py-3' },
                        { label: 'Session', className: 'px-6 py-3' },
                        { label: 'Date', className: 'px-6 py-3' },
                        { label: 'Plan', className: 'px-6 py-3 text-end' },
                        { label: 'Voice', className: 'px-6 py-3 text-end' },
                        { label: 'Scoring', className: 'px-6 py-3 text-end' },
                        { label: 'Total', className: 'px-6 py-3 text-end' },
                     ]}
                  />
                  <TableBody>
                     {list.data.length === 0 && (
                        <TableEmptyRow colSpan={7} icon={Coins}>
                           No conversations in this period. A cost is stored for
                           every conversation as soon as its question plan is
                           made.
                        </TableEmptyRow>
                     )}
                     {list.data.map((s) => (
                        <TableRow key={s.id}>
                           <TableCell className="px-6 py-4">
                              <p className="font-medium">
                                 {s.user ? s.user.name : 'Deleted user'}
                              </p>
                              {s.user ? (
                                 <p className="text-xs text-muted-foreground">
                                    {s.user.email}
                                 </p>
                              ) : null}
                           </TableCell>
                           <TableCell className="px-6 py-4 text-muted-foreground">
                              {s.mode}, {s.language}, {s.minutes} min,{' '}
                              {s.status}
                           </TableCell>
                           <TableCell className="px-6 py-4 text-muted-foreground">
                              {formatDate(s.createdAt, 'date')}
                           </TableCell>
                           <TableCell className="px-6 py-4 text-end tabular-nums">
                              {part(s.planUsd, 'plan', s.unpriced)}
                           </TableCell>
                           <TableCell className="px-6 py-4 text-end tabular-nums">
                              {part(s.voiceUsd, 'voice', s.unpriced)}
                           </TableCell>
                           <TableCell className="px-6 py-4 text-end tabular-nums">
                              {part(s.evaluationUsd, 'evaluation', s.unpriced)}
                           </TableCell>
                           <TableCell className="px-6 py-4 text-end font-semibold tabular-nums">
                              {formatUsd(s.totalUsd)}
                              {s.unpriced.length > 0 ? (
                                 <span className="block text-xs font-normal text-muted-foreground">
                                    without{' '}
                                    {s.unpriced
                                       .map((p) => PART_LABEL[p])
                                       .join(', ')}
                                 </span>
                              ) : null}
                           </TableCell>
                        </TableRow>
                     ))}
                  </TableBody>
               </Table>
            </CardContent>

            <div className="md:hidden">
               {list.data.length === 0 ? (
                  <div className="px-4 pb-4">
                     <EmptyState title="No conversations in this period">
                        A cost is stored for every conversation as soon as its
                        question plan is made.
                     </EmptyState>
                  </div>
               ) : (
                  <ul className="divide-y border-t">
                     {list.data.map((s) => (
                        <li key={s.id} className="space-y-2 p-4">
                           <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                 <p className="truncate text-[15px] font-semibold">
                                    {s.user ? s.user.name : 'Deleted user'}
                                 </p>
                                 <p className="text-[13px] text-muted-foreground">
                                    {formatDate(s.createdAt, 'date')} · {s.mode}
                                    , {s.language}, {s.minutes} min
                                 </p>
                              </div>
                              <p className="text-lg font-bold tabular-nums">
                                 {formatUsd(s.totalUsd)}
                              </p>
                           </div>
                           <dl className="grid grid-cols-3 gap-2 text-xs">
                              {(
                                 [
                                    ['Plan', s.planUsd, 'plan'],
                                    ['Voice', s.voiceUsd, 'voice'],
                                    ['Scoring', s.evaluationUsd, 'evaluation'],
                                 ] as const
                              ).map(([label, value, key]) => (
                                 <div
                                    key={key}
                                    className="rounded-lg bg-muted px-2.5 py-1.5"
                                 >
                                    <dt className="text-muted-foreground">
                                       {label}
                                    </dt>
                                    <dd className="font-semibold tabular-nums">
                                       {part(value, key, s.unpriced)}
                                    </dd>
                                 </div>
                              ))}
                           </dl>
                        </li>
                     ))}
                  </ul>
               )}
            </div>

            <TableFooter
               paginationInfo={list}
               paginationKey={COSTS_FILTER_KEY}
            />
         </Card>

         <p className="text-xs text-muted-foreground">
            A dash means that part has not happened yet (for example scoring,
            while the report is still being made).
         </p>
      </div>
   );
}
