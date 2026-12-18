'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Check, Loader2, TriangleAlert, X } from 'lucide-react';
import {
   Accordion,
   AccordionContent,
   AccordionItem,
   AccordionTrigger,
} from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { Alert, Card } from '@/components/ui/feedback';
import { cn } from '@/lib/utils';
import { apiFetch, ApiClientError } from '@/lib/api-client';
import { speakingTips, type SpeakingMetrics } from '@/lib/speaking';
import { DisputeForm } from './dispute-form';
import { RecordingPlayer } from './recording-player';

type QuestionResult = {
   questionId: string;
   topic: string | null;
   question: string | null;
   difficulty: string | null;
   asked: boolean;
   score: number;
   coveredPoints: string[];
   missedPoints: string[];
   feedback: string;
};
type Report = {
   id: string;
   disputedQuestionIds: string[];
   overallScore: number;
   summary: string;
   strengths: string[];
   improvements: string[];
   questionResults: QuestionResult[];
   speakingMetrics: SpeakingMetrics | null;
   transcript: {
      seq: number;
      speaker: 'examiner' | 'student';
      text: string;
      startedAtMs: number;
      unclear: boolean;
   }[];
   recordingAvailable: boolean;
   createdAt: string | null;
};
type State =
   | { kind: 'loading' }
   | { kind: 'evaluating' }
   | { kind: 'ready'; report: Report }
   | { kind: 'failed' }
   | { kind: 'unavailable'; message: string };

const POLL_MS = 3000;

export function ReportView({ id }: { id: string }) {
   const router = useRouter();
   const [state, setState] = useState<State>({ kind: 'loading' });
   const [retrying, setRetrying] = useState(false);
   const [retryError, setRetryError] = useState<string>();
   const [attempt, setAttempt] = useState(0); // bumped to start polling again after a retry

   useEffect(() => {
      let stopped = false;
      let timer: ReturnType<typeof setTimeout>;

      async function poll() {
         try {
            const body = await apiFetch<Report | { status: string }>(
               `/api/sessions/${id}/report`,
            );

            if (stopped) return;
            if ('overallScore' in body)
               return setState({ kind: 'ready', report: body });
            setState({ kind: 'evaluating' });
            timer = setTimeout(poll, POLL_MS);
         } catch (err) {
            if (stopped) return;
            if (
               err instanceof ApiClientError &&
               err.status === 409 &&
               err.fields.status === 'failed'
            ) {
               return setState({ kind: 'failed' });
            }
            if (err instanceof ApiClientError && err.status === 0) {
               // A dropped connection: keep trying quietly.
               timer = setTimeout(poll, POLL_MS);

               return;
            }
            setState({
               kind: 'unavailable',
               message:
                  err instanceof ApiClientError
                     ? err.message
                     : 'Could not load the report',
            });
         }
      }
      poll();

      return () => {
         stopped = true;
         clearTimeout(timer);
      };
   }, [id, attempt]);

   const retry = useCallback(async () => {
      setRetrying(true);
      setRetryError(undefined);
      try {
         await apiFetch(`/api/sessions/${id}/evaluate`, { method: 'POST' });
         setState({ kind: 'evaluating' });
         setAttempt((n) => n + 1);
      } catch (err) {
         setRetryError(
            err instanceof ApiClientError ? err.message : 'Could not retry',
         );
      } finally {
         setRetrying(false);
      }
   }, [id]);

   if (state.kind === 'loading') {
      return (
         <p role="status" className="text-muted-foreground">
            Loading report…
         </p>
      );
   }

   if (state.kind === 'evaluating') {
      return (
         <StateCard
            role="status"
            tone="warn"
            icon={<Loader2 className="size-6 animate-spin" />}
            title="Scoring your session…"
         >
            This usually takes under a minute. You can leave this page; the
            report will be here when it is ready.
         </StateCard>
      );
   }

   if (state.kind === 'failed') {
      return (
         <StateCard
            tone="bad"
            icon={<TriangleAlert className="size-6" />}
            title="We could not score this session"
            actions={
               <Button
                  size="lg"
                  className="h-12 w-full px-5 text-base md:w-auto"
                  onClick={retry}
                  disabled={retrying}
               >
                  {retrying ? 'Retrying…' : 'Try scoring again'}
               </Button>
            }
         >
            The report could not be created. Your answers are saved, so you can
            try again.
            {retryError ? (
               <span className="mt-3 block">
                  <Alert>{retryError}</Alert>
               </span>
            ) : null}
         </StateCard>
      );
   }

   if (state.kind === 'unavailable') {
      return (
         <StateCard
            tone="bad"
            icon={<TriangleAlert className="size-6" />}
            title="The report is not available"
            actions={
               <Button
                  variant="outline"
                  size="lg"
                  className="h-12 w-full px-5 text-base md:w-auto"
                  onClick={() => router.refresh()}
               >
                  Reload
               </Button>
            }
         >
            {state.message}
         </StateCard>
      );
   }

   const { report } = state;
   const asked = report.questionResults.filter((q) => q.asked);
   const notAsked = report.questionResults.length - asked.length;

   return (
      <div className="space-y-4">
         <div className="grid items-start gap-4 lg:grid-cols-2">
            <div className="space-y-4">
               <Card className="flex items-center gap-5 p-5 md:p-6">
                  <ScoreRing score={report.overallScore} />
                  <p className="text-[15px] leading-relaxed">
                     {report.summary}
                  </p>
               </Card>

               {report.speakingMetrics ? (
                  <section
                     aria-labelledby="speaking-heading"
                     className="space-y-2"
                  >
                     <h2 id="speaking-heading" className="sr-only">
                        How you spoke
                     </h2>
                     <ul className="grid gap-2.5 sm:grid-cols-3">
                        {speakingTips(report.speakingMetrics).map((t) => (
                           <li
                              key={t.label}
                              className="rounded-xl bg-muted p-3"
                           >
                              <p className="text-xs text-muted-foreground">
                                 {t.label}
                              </p>
                              <p className="text-xl font-bold">{t.value}</p>
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                 {t.tip}
                              </p>
                           </li>
                        ))}
                     </ul>
                     <p className="text-xs text-muted-foreground">
                        Worked out from the transcript and its timing, so treat
                        it as a guide. It does not change your score.
                     </p>
                  </section>
               ) : null}

               {report.recordingAvailable ? <RecordingPlayer id={id} /> : null}
            </div>

            <div className="space-y-4">
               <Card className="space-y-2 p-5">
                  <h2 className="font-semibold">Strengths</h2>
                  <List items={report.strengths} empty="None noted." />
               </Card>
               <Card className="space-y-2 p-5">
                  <h2 className="font-semibold">What to improve</h2>
                  <List items={report.improvements} empty="None noted." />
               </Card>
            </div>
         </div>

         {/* Question by question starts open; the transcript starts closed. */}
         <Accordion multiple defaultValue={['questions']} className="gap-3">
            <AccordionItem
               value="questions"
               className="rounded-2xl border bg-card px-4 not-last:border-b md:px-5"
            >
               <AccordionTrigger className="text-lg font-bold hover:no-underline">
                  Question by question
               </AccordionTrigger>
               <AccordionContent>
                  <div className="space-y-3">
                     {asked.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                           No questions were asked in this session.
                        </p>
                     ) : null}
                     {asked.map((q, i) => (
                        <div
                           key={q.questionId}
                           className="space-y-3 rounded-xl border p-4 md:p-5"
                        >
                           <div className="flex items-start justify-between gap-3">
                              <p className="leading-snug font-semibold">
                                 {i + 1}. {q.question ?? q.questionId}
                              </p>
                              <span
                                 className={cn(
                                    'shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold',
                                    q.score >= 5
                                       ? 'bg-ok-bg text-ok'
                                       : 'bg-bad-bg text-destructive',
                                 )}
                              >
                                 {q.score}/10
                              </span>
                           </div>
                           {q.topic ? (
                              <p className="text-xs text-muted-foreground">
                                 {q.topic}
                              </p>
                           ) : null}
                           {q.feedback ? (
                              <p className="text-sm">{q.feedback}</p>
                           ) : null}
                           <PointList
                              tone="ok"
                              items={q.coveredPoints}
                              empty="Nothing covered."
                           />
                           <PointList
                              tone="bad"
                              items={q.missedPoints}
                              empty="Nothing missed."
                           />
                           <DisputeForm
                              reportId={report.id}
                              questionId={q.questionId}
                              alreadyFlagged={report.disputedQuestionIds.includes(
                                 q.questionId,
                              )}
                           />
                        </div>
                     ))}
                     {notAsked > 0 ? (
                        <p className="text-xs text-muted-foreground">
                           {notAsked} planned question
                           {notAsked === 1 ? ' was' : 's were'} not reached.
                           They do not lower your score.
                        </p>
                     ) : null}
                  </div>
               </AccordionContent>
            </AccordionItem>

            <AccordionItem
               value="transcript"
               className="rounded-2xl border bg-card px-4 not-last:border-b md:px-5"
            >
               <AccordionTrigger className="text-lg font-bold hover:no-underline">
                  Transcript ({report.transcript.length} turns)
               </AccordionTrigger>
               <AccordionContent>
                  {report.transcript.length === 0 ? (
                     <p className="text-sm text-muted-foreground">
                        No transcript was saved for this session.
                     </p>
                  ) : (
                     <ol className="space-y-3 text-sm">
                        {report.transcript.map((turn) => (
                           <li key={turn.seq} className="flex gap-3">
                              <span className="w-12 shrink-0 text-xs text-muted-foreground tabular-nums">
                                 {clock(turn.startedAtMs)}
                              </span>
                              <p>
                                 <span className="font-semibold">
                                    {turn.speaker === 'examiner'
                                       ? 'Examiner'
                                       : 'You'}
                                    :
                                 </span>{' '}
                                 {turn.unclear ? (
                                    <span className="text-muted-foreground italic">
                                       (unclear audio, not scored)
                                    </span>
                                 ) : (
                                    turn.text
                                 )}
                              </p>
                           </li>
                        ))}
                     </ol>
                  )}
               </AccordionContent>
            </AccordionItem>
         </Accordion>
      </div>
   );
}

function ScoreRing({ score }: { score: number }) {
   const r = 52;
   const c = 2 * Math.PI * r;
   const pct = Math.max(0, Math.min(100, score));

   return (
      <div
         role="img"
         aria-label={`Overall score ${score} out of 100`}
         className="relative size-[100px] shrink-0 md:size-[120px]"
      >
         <svg
            viewBox="0 0 120 120"
            className="size-full -rotate-90"
            aria-hidden
         >
            <circle
               cx="60"
               cy="60"
               r={r}
               fill="none"
               strokeWidth={10}
               className="stroke-muted"
            />
            <circle
               cx="60"
               cy="60"
               r={r}
               fill="none"
               strokeWidth={10}
               strokeLinecap="round"
               className="stroke-primary"
               strokeDasharray={c}
               strokeDashoffset={c * (1 - pct / 100)}
            />
         </svg>
         <div className="absolute inset-0 flex flex-col items-center justify-center">
            <b className="text-[28px] leading-none md:text-[32px]">{score}</b>
            <span className="text-xs text-muted-foreground">out of 100</span>
         </div>
      </div>
   );
}

function StateCard({
   tone,
   icon,
   title,
   children,
   actions,
   role,
}: {
   tone: 'warn' | 'bad';
   icon: React.ReactNode;
   title: string;
   children: React.ReactNode;
   actions?: React.ReactNode;
   role?: 'status';
}) {
   return (
      <div role={role}>
         <Card className="mx-auto flex max-w-lg flex-col items-center gap-3.5 px-5 py-8 text-center md:p-10">
            <span
               className={cn(
                  'flex size-14 items-center justify-center rounded-full',
                  tone === 'warn'
                     ? 'bg-warn-bg text-warn'
                     : 'bg-bad-bg text-destructive',
               )}
            >
               {icon}
            </span>
            <h2 className="text-lg font-bold md:text-xl">{title}</h2>
            <div className="max-w-sm text-sm leading-relaxed text-muted-foreground">
               {children}
            </div>
            {actions}
         </Card>
      </div>
   );
}

function PointList({
   tone,
   items,
   empty,
}: {
   tone: 'ok' | 'bad';
   items: string[];
   empty: string;
}) {
   const Icon = tone === 'ok' ? Check : X;
   const color = tone === 'ok' ? 'text-ok' : 'text-destructive';

   return (
      <ul className="space-y-1.5">
         {(items.length ? items : [empty]).map((item) => (
            <li key={item} className={cn('flex gap-2 text-sm', color)}>
               <Icon className="mt-0.5 size-4 shrink-0" />
               <span>{item}</span>
            </li>
         ))}
      </ul>
   );
}

// 75000 -> "1:15"
function clock(ms: number) {
   const total = Math.max(0, Math.round(ms / 1000));

   return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function List({ items, empty }: { items: string[]; empty: string }) {
   if (items.length === 0)
      return <p className="text-sm text-muted-foreground">{empty}</p>;

   return (
      <ul className="ml-4 list-disc space-y-1 text-sm">
         {items.map((item) => (
            <li key={item}>{item}</li>
         ))}
      </ul>
   );
}
