import { Suspense } from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { Mic } from 'lucide-react';
import { PageHeader, StatCard } from '@/components/page-header';
import { StatusBadge } from '@/components/status-badge';
import { Card, EmptyState, PageSkeleton } from '@/components/ui/feedback';
import { LinkButton } from '@/components/ui/link-button';
import { formatDate } from '@/lib/format-date';
import { getPageUser } from '@/lib/page-auth';
import { LANGUAGE_LABEL, MODE_LABEL, minutes } from '@/lib/session-labels';
import { listSessions } from '@/services/sessions/list-sessions';
import { getMe } from '@/services/users/get-me';

export const metadata: Metadata = { title: 'Dashboard · MockTalk' };

export default function DashboardPage() {
   return (
      <Suspense fallback={<PageSkeleton />}>
         <DashboardContent />
      </Suspense>
   );
}

async function DashboardContent() {
   const user = await getPageUser();
   const [me, recent] = await Promise.all([
      getMe(user.id),
      listSessions(user.id, { limit: 5 }),
   ]);
   const firstName = me.name.split(' ')[0];
   // Minutes left as a share of the monthly allowance, for the bar.
   const share = me.minutesAllowed
      ? Math.max(
           0,
           Math.min(
              100,
              Math.round((me.minutesLeft / me.minutesAllowed) * 100),
           ),
        )
      : 0;

   return (
      <>
         <PageHeader
            title={`Hello, ${firstName}`}
            description="Here is where you stand today."
         />

         <div className="grid gap-4 lg:grid-cols-3">
            <Card className="flex flex-col gap-4 p-5 md:p-6 lg:col-span-2">
               <div className="flex items-end justify-between gap-3">
                  <div>
                     <p className="text-[13px] text-muted-foreground">
                        Practice minutes left this month
                     </p>
                     <p className="text-4xl leading-tight font-bold tracking-tight md:text-5xl">
                        {me.minutesLeft}
                        {me.minutesAllowed ? (
                           <span className="ml-1.5 text-base font-medium text-muted-foreground md:text-lg">
                              of {me.minutesAllowed}
                           </span>
                        ) : null}
                     </p>
                  </div>
                  <p className="text-xs text-muted-foreground">
                     Resets {formatDate(me.periodEndsAt, 'date')}
                  </p>
               </div>
               <div
                  role="progressbar"
                  aria-label="Minutes left"
                  aria-valuenow={share}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-2 overflow-hidden rounded-full bg-muted"
               >
                  <div
                     className="h-full rounded-full bg-primary"
                     style={{ width: `${share}%` }}
                  />
               </div>
               <div className="flex flex-wrap gap-2">
                  <LinkButton
                     href="/sessions/new"
                     size="lg"
                     className="h-12 flex-1 gap-2 text-base sm:flex-none sm:px-6"
                  >
                     <Mic className="size-5" />
                     Start a new session
                  </LinkButton>
                  <LinkButton
                     href="/materials/new"
                     variant="outline"
                     size="lg"
                     className="h-12 flex-1 px-5 text-base sm:flex-none"
                  >
                     Add material
                  </LinkButton>
               </div>
            </Card>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
               <StatCard
                  label="Sessions done"
                  value={
                     recent.items.filter((s) => s.status === 'completed').length
                  }
                  hint="in the last five"
               />
               <StatCard
                  label="Latest score"
                  value={
                     recent.items.find((s) => s.overallScore !== null)
                        ?.overallScore ?? '–'
                  }
                  hint="out of 100"
               />
            </div>
         </div>

         <section aria-labelledby="recent-heading" className="mt-8">
            <div className="mb-3 flex items-center justify-between">
               <h2 id="recent-heading" className="text-lg font-semibold">
                  Recent sessions
               </h2>
               <Link
                  href="/history"
                  className="text-sm font-semibold text-primary"
               >
                  See all
               </Link>
            </div>
            {recent.items.length === 0 ? (
               <EmptyState title="No sessions yet">
                  Add a study material first, then start your first practice
                  call.
               </EmptyState>
            ) : (
               <ul className="flex flex-col gap-2.5">
                  {recent.items.map((s) => (
                     <li key={s.id}>
                        <Link
                           href={`/sessions/${s.id}`}
                           className="flex items-center justify-between gap-3 rounded-2xl border bg-card px-4 py-3.5 transition-colors hover:bg-muted/50"
                        >
                           <span className="min-w-0">
                              <span className="block text-[15px] font-semibold">
                                 {MODE_LABEL[s.mode]} ·{' '}
                                 {LANGUAGE_LABEL[s.language]} ·{' '}
                                 {minutes(s.durationSec)}
                              </span>
                              <span className="mt-1 flex items-center gap-2 text-[13px] text-muted-foreground">
                                 <StatusBadge status={s.status} />
                                 {formatDate(s.createdAt, 'date')}
                              </span>
                           </span>
                           <span className="text-2xl font-bold text-primary">
                              {s.overallScore ?? '–'}
                           </span>
                        </Link>
                     </li>
                  ))}
               </ul>
            )}
         </section>
      </>
   );
}
