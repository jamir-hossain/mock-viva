import { Suspense } from 'react';
import type { Metadata } from 'next';
import { PageHeader, StatCard } from '@/components/page-header';
import { StatusBadge } from '@/components/status-badge';
import { Card, EmptyState, PageSkeleton } from '@/components/ui/feedback';
import { LinkButton } from '@/components/ui/link-button';
import { formatDate } from '@/lib/format-date';
import { getPageUser } from '@/lib/page-auth';
import { LANGUAGE_LABEL, MODE_LABEL } from '@/lib/session-labels';
import { listSessionsPage } from '@/services/sessions/list-sessions-page';
import { getMe } from '@/services/users/get-me';

export const metadata: Metadata = { title: 'Usage & plan · MockTalk' };

export default function UsagePage() {
   return (
      <>
         <PageHeader
            title="Usage & plan"
            description="Your practice minutes this month."
         />
         <Suspense fallback={<PageSkeleton />}>
            <UsageContent />
         </Suspense>
      </>
   );
}

// Minutes used in a call, one decimal ("4.5 min"); a session that never ran has none.
const used = (secondsUsed: number | null) =>
   secondsUsed === null ? '–' : `${Math.round(secondsUsed / 6) / 10} min`;

async function UsageContent() {
   const user = await getPageUser();
   const [me, recent] = await Promise.all([
      getMe(user.id),
      listSessionsPage(
         user.id,
         { search: '', page: 1, perPage: 10 },
         '/account/usage',
      ),
   ]);
   const share = me.minutesAllowed
      ? Math.max(
           0,
           Math.min(
              100,
              Math.round((me.minutesLeft / me.minutesAllowed) * 100),
           ),
        )
      : 0;
   const minutesUsed = Math.max(0, me.minutesAllowed - me.minutesLeft);

   return (
      <div className="max-w-3xl space-y-8">
         <Card className="flex flex-col gap-4 p-5 md:p-6">
            <div className="flex items-end justify-between gap-3">
               <div>
                  <p className="text-[13px] text-muted-foreground">
                     Minutes left this month
                  </p>
                  <p className="text-4xl leading-tight font-bold tracking-tight md:text-5xl">
                     {me.minutesLeft}
                     <span className="ml-1.5 text-base font-medium text-muted-foreground md:text-lg">
                        of {me.minutesAllowed}
                     </span>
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
            <div className="grid grid-cols-2 gap-3">
               <StatCard
                  label="Used"
                  value={minutesUsed}
                  hint="minutes this period"
               />
               <StatCard
                  label="Plan"
                  value="Free"
                  hint={`${me.minutesAllowed} min a month`}
               />
            </div>
         </Card>

         <section aria-labelledby="recent-heading" className="space-y-3">
            <h2 id="recent-heading" className="text-lg font-semibold">
               Recent sessions
            </h2>
            {recent.data.length === 0 ? (
               <EmptyState title="No sessions yet">
                  <LinkButton href="/sessions/new" className="h-11 px-5">
                     Start a session
                  </LinkButton>
               </EmptyState>
            ) : (
               <Card className="p-0">
                  <ul className="divide-y">
                     {recent.data.map((s) => (
                        <li
                           key={s.id}
                           className="flex min-h-14 items-center justify-between gap-3 px-5 py-3"
                        >
                           <span className="min-w-0">
                              <span className="block text-[15px] font-semibold">
                                 {MODE_LABEL[s.mode]} ·{' '}
                                 {LANGUAGE_LABEL[s.language]}
                              </span>
                              <span className="mt-1 flex items-center gap-2 text-[13px] text-muted-foreground">
                                 <StatusBadge status={s.status} />
                                 {formatDate(s.createdAt, 'date')}
                              </span>
                           </span>
                           <span className="shrink-0 text-[15px] font-semibold tabular-nums">
                              {used(s.secondsUsed)}
                           </span>
                        </li>
                     ))}
                  </ul>
               </Card>
            )}
         </section>
      </div>
   );
}
