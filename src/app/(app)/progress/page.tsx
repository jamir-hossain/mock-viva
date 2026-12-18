import { PageHeader, StatCard } from '@/components/page-header';
import { Card, EmptyState, PageSkeleton } from '@/components/ui/feedback';
import { LinkButton } from '@/components/ui/link-button';
import { formatDate } from '@/lib/format-date';
import { getPageUser } from '@/lib/page-auth';
import { getProgress } from '@/services/progress/get-progress';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Bars } from './partials/bars';
import { ScoreTrend } from './partials/score-trend';
import { TopicStrength } from './partials/topic-strength';

export const metadata: Metadata = { title: 'Progress · MockTalk' };

const day = (d: Date) => formatDate(d, 'date');

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function ProgressPage({
   searchParams,
}: {
   searchParams: SearchParams;
}) {
   return (
      <>
         <PageHeader
            title="Progress"
            description="How your scores and topics change over time."
         />
         <Suspense fallback={<PageSkeleton />}>
            <ProgressContent searchParams={searchParams} />
         </Suspense>
      </>
   );
}

async function ProgressContent({
   searchParams,
}: {
   searchParams: SearchParams;
}) {
   const user = await getPageUser();
   const raw = await searchParams;
   const { scoreHistory } = await getProgress(user.id);

   if (scoreHistory.length === 0) {
      return (
         <EmptyState title="No finished sessions yet">
            <p className="mb-4">
               Your scores and topics appear here after your first scored call.
            </p>
            <LinkButton href="/sessions/new" className="h-11 px-5">
               Start a session
            </LinkButton>
         </EmptyState>
      );
   }

   const first = day(scoreHistory[0].date);
   const last = day(scoreHistory[scoreHistory.length - 1].date);
   const pace = scoreHistory.filter((s) => s.wordsPerMinute !== null);

   const scores = scoreHistory.map((s) => s.overallScore);
   const average = Math.round(
      scores.reduce((a, b) => a + b, 0) / scores.length,
   );
   const best = Math.max(...scores);
   // Change from the previous scored session to the latest one.
   const delta =
      scores.length > 1
         ? scores[scores.length - 1] - scores[scores.length - 2]
         : null;

   return (
      <div className="space-y-8">
         <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard
               label="Scored sessions"
               value={scores.length}
               hint="recent history"
            />
            <StatCard label="Average score" value={average} hint="out of 100" />
            <StatCard label="Best score" value={best} hint="out of 100" />
            <StatCard
               label="Latest change"
               value={delta === null ? '–' : `${delta > 0 ? '+' : ''}${delta}`}
               hint="vs the session before"
            />
         </div>

         <section aria-labelledby="score-heading" className="space-y-3">
            <h2 id="score-heading" className="text-lg font-semibold">
               Score per session
            </h2>
            <Card className="p-4 md:p-6">
               <ScoreTrend
                  first={first}
                  last={last}
                  points={scoreHistory.map((s) => ({
                     key: s.sessionId,
                     value: s.overallScore,
                     label: `${day(s.date)}: ${s.overallScore}/100`,
                  }))}
               />
            </Card>
         </section>

         <TopicStrength userId={user.id} raw={raw} />

         <section aria-labelledby="pace-heading" className="space-y-3">
            <h2 id="pace-heading" className="text-lg font-semibold">
               Speaking pace
            </h2>
            {pace.length < 2 ? (
               <EmptyState title="Not enough data yet">
                  The pace trend needs at least two sessions with enough speech.
               </EmptyState>
            ) : (
               <Card className="p-4 md:p-6">
                  <Bars
                     label="Words per minute per session"
                     max={Math.max(
                        200,
                        ...pace.map((s) => s.wordsPerMinute ?? 0),
                     )}
                     unit="words/min"
                     first={day(pace[0].date)}
                     last={day(pace[pace.length - 1].date)}
                     bars={pace.map((s) => ({
                        key: s.sessionId,
                        value: s.wordsPerMinute,
                        title: `${day(s.date)}: ${s.wordsPerMinute} words/min`,
                     }))}
                  />
                  <p className="mt-2 text-xs text-muted-foreground">
                     A clear pace for speaking is about 110 to 160 words a
                     minute.
                  </p>
               </Card>
            )}
         </section>
      </div>
   );
}
