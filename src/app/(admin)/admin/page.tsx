import { Suspense } from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { PageHeader, StatCard } from '@/components/page-header';
import { Card, EmptyState, PageSkeleton } from '@/components/ui/feedback';
import { LinkButton } from '@/components/ui/link-button';
import { formatUsd } from '@/lib/format-usd';
import { getPageAdmin } from '@/lib/page-auth';
import { getUsage } from '@/services/admin/get-usage';
import { listDisputes } from '@/services/admin/list-disputes';
import { listUsersPage } from '@/services/admin/list-users-page';
import { RoleBadge } from './badges';
import { UsageChart } from './usage-chart';

export const metadata: Metadata = { title: 'Admin · MockTalk' };

type SearchParams = Promise<{ days?: string }>;

const RANGES = [7, 30, 90] as const;
const DAY_MS = 86_400_000;
const number = (n: number) => n.toLocaleString('en-GB');

export default function AdminOverviewPage({
   searchParams,
}: {
   searchParams: SearchParams;
}) {
   return (
      <>
         <PageHeader
            title="Overview"
            description="Usage, costs and what needs your attention."
         />
         <Suspense fallback={<PageSkeleton />}>
            <OverviewContent searchParams={searchParams} />
         </Suspense>
      </>
   );
}

async function OverviewContent({
   searchParams,
}: {
   searchParams: SearchParams;
}) {
   await getPageAdmin();
   const raw = await searchParams;
   const days = RANGES.find((r) => String(r) === raw.days) ?? 30;

   const now = new Date();
   const [usage, disputes, users] = await Promise.all([
      getUsage({ from: new Date(now.getTime() - days * DAY_MS) }, now),
      listDisputes({ status: 'open', limit: 50 }),
      listUsersPage({ search: '', page: 1, perPage: 5 }, '/admin/users'),
   ]);

   // Days without sessions are filled in, so the chart's time axis is even.
   const perDay = new Map(usage.sessionsByDay.map((d) => [d.date, d.sessions]));
   const chartDays: { date: string; sessions: number }[] = [];
   for (
      let t = Date.UTC(
         usage.from.getUTCFullYear(),
         usage.from.getUTCMonth(),
         usage.from.getUTCDate(),
      );
      t <= usage.to.getTime();
      t += DAY_MS
   ) {
      const date = new Date(t).toISOString().slice(0, 10);
      chartDays.push({ date, sessions: perDay.get(date) ?? 0 });
   }

   const rangeHref = (r: number) => (r === 30 ? '/admin' : `/admin?days=${r}`);
   const openDisputes = `${disputes.items.length}${disputes.nextCursor ? '+' : ''}`;
   const languages =
      Object.entries(usage.byLanguage)
         .map(([l, n]) => `${n} ${l}`)
         .join(', ') || 'no sessions yet';

   return (
      <div className="space-y-5">
         <section aria-labelledby="usage-heading" className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
               <h2 id="usage-heading" className="text-lg font-semibold">
                  Usage, last {days} days
               </h2>
               <nav
                  aria-label="Time range"
                  className="flex gap-1 rounded-xl bg-muted p-1 text-sm"
               >
                  {RANGES.map((r) => (
                     <Link
                        key={r}
                        href={rangeHref(r)}
                        aria-current={r === days ? 'page' : undefined}
                        className={`inline-flex min-h-11 items-center rounded-lg px-4 font-semibold md:min-h-9 ${r === days ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'}`}
                     >
                        {r} days
                     </Link>
                  ))}
               </nav>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
               <StatCard
                  label="Sessions"
                  value={number(usage.totalSessions)}
                  hint={languages}
               />
               <StatCard
                  label="Call minutes"
                  value={number(usage.totalMinutes)}
                  hint={`${number(usage.failedSessions)} failed session${usage.failedSessions === 1 ? '' : 's'}`}
               />
               <StatCard
                  label="AI cost"
                  value={
                     usage.sessionsWithCost === 0
                        ? 'None yet'
                        : formatUsd(usage.aiCostUsd)
                  }
                  hint={
                     usage.sessionsWithCost === 0
                        ? 'Stored for every conversation'
                        : `${usage.sessionsWithCost} conversations`
                  }
               />
               <StatCard
                  label="Open disputes"
                  value={openDisputes}
                  hint={
                     disputes.items.length === 0
                        ? 'nothing waiting'
                        : 'need a review'
                  }
               />
            </div>

            <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
               <div className="space-y-4">
                  {usage.totalSessions === 0 ? (
                     <EmptyState title="No sessions in this period">
                        Sessions appear here once students start practicing.
                     </EmptyState>
                  ) : (
                     <Card className="space-y-3 p-4 md:p-5">
                        <h3 className="text-sm font-semibold">
                           Sessions per day
                        </h3>
                        <UsageChart days={chartDays} />
                     </Card>
                  )}

                  {disputes.items.length > 0 ? (
                     <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-warn-bg px-5 py-4 text-warn">
                        <p className="text-sm">
                           <b>
                              {openDisputes} open score dispute
                              {disputes.items.length === 1 ? '' : 's'}
                           </b>
                           <br />
                           from students
                        </p>
                        <LinkButton
                           href="/admin/disputes"
                           variant="outline"
                           className="h-11 bg-background px-5 text-foreground md:h-10"
                        >
                           Review
                        </LinkButton>
                     </div>
                  ) : null}
               </div>

               <Card className="overflow-hidden p-0">
                  <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                     <h3 className="font-semibold">
                        Users{' '}
                        <span className="text-xs font-medium text-muted-foreground">
                           {users.total}
                        </span>
                     </h3>
                     <LinkButton
                        href="/admin/users"
                        className="h-11 px-4 md:h-10"
                     >
                        Add examiner
                     </LinkButton>
                  </div>
                  {users.data.length === 0 ? (
                     <p className="border-t px-4 py-6 text-sm text-muted-foreground">
                        No users yet.
                     </p>
                  ) : (
                     <ul>
                        {users.data.map((u) => (
                           <li
                              key={u.id}
                              className="flex min-h-14 items-center justify-between gap-3 border-t px-4 py-2.5"
                           >
                              <span className="min-w-0">
                                 <span className="block truncate text-sm font-semibold">
                                    {u.name}
                                 </span>
                                 <span className="block truncate text-xs text-muted-foreground">
                                    {u.email}
                                 </span>
                              </span>
                              <RoleBadge role={u.role} />
                           </li>
                        ))}
                     </ul>
                  )}
                  <Link
                     href="/admin/users"
                     className="flex min-h-11 items-center justify-center border-t text-sm font-semibold text-primary"
                  >
                     See all users
                  </Link>
               </Card>
            </div>

            {usage.voice.length > 0 || usage.llm.inputTokens > 0 ? (
               <div className="grid gap-4 md:grid-cols-2">
                  <Card className="space-y-2">
                     <h3 className="text-sm font-semibold">Voice</h3>
                     <ul className="space-y-1 text-sm">
                        {usage.voice.map((v) => (
                           <li
                              key={`${v.provider}/${v.model}`}
                              className="flex justify-between gap-3"
                           >
                              <span className="break-all">
                                 {v.provider} · {v.model}
                              </span>
                              <span className="whitespace-nowrap text-muted-foreground">
                                 {number(v.minutes)} min · {v.sessions}
                              </span>
                           </li>
                        ))}
                     </ul>
                  </Card>
                  <Card className="space-y-2">
                     <h3 className="text-sm font-semibold">Text AI tokens</h3>
                     <p className="text-sm">
                        {number(usage.llm.inputTokens)} in ·{' '}
                        {number(usage.llm.outputTokens)} out
                     </p>
                     <ul className="space-y-1 text-xs text-muted-foreground">
                        {[
                           ...usage.llm.plan.map((r) => ({
                              ...r,
                              step: 'plan',
                           })),
                           ...usage.llm.evaluation.map((r) => ({
                              ...r,
                              step: 'evaluation',
                           })),
                        ].map((r) => (
                           <li
                              key={`${r.step}/${r.model}`}
                              className="flex justify-between gap-3"
                           >
                              <span className="break-all">
                                 {r.step} · {r.model}
                              </span>
                              <span className="whitespace-nowrap">
                                 {number(r.inputTokens)} /{' '}
                                 {number(r.outputTokens)}
                              </span>
                           </li>
                        ))}
                     </ul>
                  </Card>
               </div>
            ) : null}
         </section>
      </div>
   );
}
