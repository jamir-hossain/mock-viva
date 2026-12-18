'use client';

import { useRouter } from 'next/navigation';
import { Captions, Mic, MicOff, Timer, X } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { Alert, Card } from '@/components/ui/feedback';
import { LinkButton } from '@/components/ui/link-button';
import { callApi, requestMicrophone } from '@/lib/call/call-api';
import { CallController } from '@/lib/call/call-controller';
import { formatClock } from '@/lib/call/format';
import { LANGUAGE_LABEL, MODE_LABEL, minutes } from '@/lib/session-labels';
import { createVoiceClient } from '@/lib/voice/client';
import { cn } from '@/lib/utils';

type Props = {
   sessionId: string;
   mode: string;
   language: string;
   durationSec: number;
   recordingConsent: boolean;
};

export function CallScreen({
   sessionId,
   mode,
   language,
   durationSec,
   recordingConsent,
}: Props) {
   const router = useRouter();
   const [showCaptions, setShowCaptions] = useState(true);
   const [controller] = useState(
      () =>
         new CallController({
            sessionId,
            api: callApi,
            requestMic: requestMicrophone,
            createVoice: createVoiceClient,
            recordingConsent,
         }),
   );
   const state = useSyncExternalStore(
      controller.subscribe,
      controller.getState,
      controller.getState,
   );

   // Leaving the page (or closing the tab) stops the audio; the server closes an unfinished call itself.
   useEffect(() => () => controller.dispose(), [controller]);

   const busy =
      state.phase === 'starting' ||
      state.phase === 'live' ||
      state.phase === 'ending';
   useEffect(() => {
      if (!busy) return;
      const warn = (e: BeforeUnloadEvent) => e.preventDefault();
      window.addEventListener('beforeunload', warn);

      return () => window.removeEventListener('beforeunload', warn);
   }, [busy]);

   // A normal ending goes straight to the report; an ending with a notice waits for the student.
   useEffect(() => {
      if (state.phase !== 'ended' || state.message) return;
      // A little longer when the recording could not be saved, so the notice can be read.
      const timer = setTimeout(
         () => router.push(`/sessions/${sessionId}`),
         state.recording === 'failed' ? 4000 : 1200,
      );

      return () => clearTimeout(timer);
   }, [state.phase, state.message, state.recording, router, sessionId]);

   function onEnd() {
      if (window.confirm('End the call now? You will get your report.'))
         void controller.end('student_ended');
   }

   const title = `${MODE_LABEL[mode]} · ${LANGUAGE_LABEL[language]}`;

   if (state.phase === 'idle') {
      return (
         <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-5 px-4 py-8">
            <h1 className="text-2xl font-bold tracking-tight">
               {title} · {minutes(durationSec)}
            </h1>
            {state.message ? <Alert>{state.message}</Alert> : null}
            <Card className="space-y-3 text-sm">
               <p>
                  When you press Start, your browser asks to use the microphone,
                  then the examiner greets you and asks the first question.
               </p>
               <ul className="ml-4 list-disc space-y-1 text-muted-foreground">
                  <li>
                     Use headphones if you can: it stops the examiner&apos;s
                     voice being picked up by the microphone.
                  </li>
                  <li>You can interrupt the examiner at any time.</li>
                  <li>
                     The call ends by itself after {minutes(durationSec)}; a
                     warning is given one minute before.
                  </li>
                  <li>
                     Needs a secure page (https or localhost) and an internet
                     connection.
                  </li>
               </ul>
            </Card>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
               <Button
                  size="lg"
                  className="h-12 gap-2 px-6 text-base"
                  onClick={() => void controller.start()}
               >
                  <Mic className="size-5" />
                  Start call
               </Button>
               <LinkButton
                  href={`/sessions/${sessionId}`}
                  variant="outline"
                  size="lg"
                  className="h-12 px-6 text-base"
               >
                  Back
               </LinkButton>
            </div>
         </div>
      );
   }

   if (state.phase === 'ended' || state.phase === 'error') {
      return (
         <div
            className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-4 px-4 py-8"
            role="status"
         >
            <h1 className="text-2xl font-bold tracking-tight">
               {state.phase === 'error'
                  ? 'Something went wrong'
                  : 'Call finished'}
            </h1>
            {state.message ? (
               <Alert tone={state.phase === 'error' ? 'error' : 'info'}>
                  {state.message}
               </Alert>
            ) : null}
            {state.recording === 'failed' ? (
               <Alert>
                  The conversation could not be saved. Your report is not
                  affected.
               </Alert>
            ) : null}
            {state.unsavedTurns > 0 ? (
               <Alert>
                  Some of your last answers could not be saved (
                  {state.unsavedTurns}).
               </Alert>
            ) : null}
            {!state.message ? (
               <p className="text-sm text-muted-foreground">
                  Preparing your report…
               </p>
            ) : null}
            <div className="flex flex-col gap-3 sm:flex-row">
               <LinkButton
                  href={`/sessions/${sessionId}`}
                  size="lg"
                  className="h-12 px-6 text-base"
               >
                  View report
               </LinkButton>
               <LinkButton
                  href={`/sessions/${sessionId}`}
                  variant="outline"
                  size="lg"
                  className="h-12 px-6 text-base"
               >
                  Session page
               </LinkButton>
            </div>
         </div>
      );
   }

   const reconnecting = state.connection === 'reconnecting';
   const speaker = state.caption?.speaker === 'examiner' ? 'Examiner' : 'You';
   const examinerSpeaking = state.caption?.speaker === 'examiner';
   const oneMinuteLeft =
      state.remainingSec !== null && state.remainingSec <= 60;
   // Share of the call time already used, for the thin bar under the top bar.
   const elapsedShare =
      state.remainingSec === null
         ? 0
         : Math.max(
              0,
              Math.min(
                 100,
                 ((durationSec - state.remainingSec) / durationSec) * 100,
              ),
           );
   const statusText =
      state.phase === 'starting'
         ? 'Connecting…'
         : state.phase === 'ending'
           ? state.recording === 'saving'
              ? 'Saving the conversation…'
              : 'Saving…'
           : reconnecting
             ? 'Reconnecting…'
             : state.muted
               ? 'You are muted'
               : examinerSpeaking
                 ? 'Examiner is speaking…'
                 : 'Listening…';

   const captionsCard = (
      <div
         aria-live="polite"
         aria-label="Captions"
         className="flex flex-col gap-2"
      >
         <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Live captions
         </p>
         {state.caption ? (
            <>
               <span className="text-xs font-semibold text-muted-foreground">
                  {speaker}
               </span>
               <p className="text-lg leading-relaxed md:text-xl md:leading-relaxed">
                  {state.caption.text}
               </p>
            </>
         ) : (
            <p className="text-muted-foreground">
               Captions appear here. Say hello when the examiner greets you.
            </p>
         )}
      </div>
   );

   const warning = oneMinuteLeft ? (
      <div
         role="status"
         className="flex items-center gap-2.5 rounded-xl bg-warn-bg px-3.5 py-3 text-sm font-semibold text-warn"
      >
         <Timer className="size-[18px] shrink-0" />
         One minute left. The examiner will wrap up.
      </div>
   ) : null;

   const bars = [20, 38, 58, 72, 52, 34, 18];

   return (
      <div className="flex min-h-svh flex-1 flex-col bg-background">
         <header className="flex h-16 shrink-0 items-center justify-between border-b px-5 md:px-7">
            <h1 className="text-sm font-bold md:text-base">{title}</h1>
            <span
               role="timer"
               aria-label="Time left"
               className="inline-flex items-center gap-2 rounded-full border bg-card px-3.5 py-2 text-sm font-bold tabular-nums"
            >
               <span
                  aria-hidden
                  className={cn(
                     'size-2 rounded-full',
                     state.recording === 'on'
                        ? 'animate-pulse bg-destructive'
                        : 'bg-muted-foreground',
                  )}
               />
               <span className="sr-only">
                  {state.recording === 'on'
                     ? 'Recording the conversation. '
                     : ''}
               </span>
               {state.remainingSec === null
                  ? '–:––'
                  : formatClock(state.remainingSec)}
            </span>
         </header>
         <div className="h-1 bg-muted">
            <div
               className="h-full bg-primary transition-[width]"
               style={{ width: `${elapsedShare}%` }}
            />
         </div>
         <div className="flex min-h-0 flex-1 flex-col md:flex-row">
            <div className="flex flex-1 flex-col items-center justify-center gap-5 px-5 py-6">
               <span className="rounded-full bg-soft px-3.5 py-1.5 text-sm font-semibold text-soft-foreground">
                  {minutes(durationSec)} {MODE_LABEL[mode].toLowerCase()}
               </span>

               <div
                  aria-hidden
                  className="relative flex size-[200px] items-center justify-center md:size-60"
               >
                  <div
                     className={cn(
                        'absolute inset-0 rounded-full bg-primary/10',
                        examinerSpeaking && 'animate-pulse',
                     )}
                  />
                  <div className="absolute inset-6 rounded-full bg-primary/15 md:inset-[30px]" />
                  <div className="flex size-28 items-center justify-center gap-[5px] rounded-full bg-primary md:size-32 md:gap-1.5">
                     {bars.map((h, i) => (
                        <span
                           key={i}
                           className={cn(
                              'w-1.5 rounded-sm bg-primary-foreground md:w-[7px]',
                              examinerSpeaking && 'animate-pulse',
                           )}
                           style={{
                              height: state.muted ? 8 : h,
                              animationDelay: `${i * 90}ms`,
                           }}
                        />
                     ))}
                  </div>
               </div>

               <p className="font-semibold text-muted-foreground">
                  {statusText}
               </p>

               {state.muted ? (
                  <p className="text-center text-sm text-muted-foreground">
                     The examiner cannot hear you while you are muted.
                  </p>
               ) : null}

               {/* Captions below the orb on phones; a column on the right on desktops. */}
               {showCaptions ? (
                  <div className="w-full max-w-md rounded-2xl border bg-card p-4 md:hidden">
                     {captionsCard}
                  </div>
               ) : null}
               {warning ? (
                  <div className="w-full max-w-md md:hidden">{warning}</div>
               ) : null}

               <div className="mt-2 flex items-start justify-center gap-7 md:gap-8">
                  <RoundControl label={state.muted ? 'Unmute' : 'Mute'}>
                     <Button
                        variant="outline"
                        aria-label={
                           state.muted ? 'Unmute microphone' : 'Mute microphone'
                        }
                        aria-pressed={state.muted}
                        onClick={() => controller.setMuted(!state.muted)}
                        disabled={state.phase !== 'live'}
                        className="size-16 rounded-full"
                     >
                        {state.muted ? (
                           <MicOff className="size-6" />
                        ) : (
                           <Mic className="size-6" />
                        )}
                     </Button>
                  </RoundControl>
                  <RoundControl label="End call">
                     <Button
                        variant="destructive"
                        aria-label="End call"
                        onClick={onEnd}
                        disabled={state.phase === 'ending'}
                        className="size-[76px] rounded-full bg-destructive text-background hover:bg-destructive/90 dark:bg-destructive dark:text-background"
                     >
                        <X className="size-7" />
                     </Button>
                  </RoundControl>
                  <RoundControl label="Captions">
                     <Button
                        variant="secondary"
                        aria-label="Show captions"
                        aria-pressed={showCaptions}
                        onClick={() => setShowCaptions((v) => !v)}
                        className="size-16 rounded-full bg-soft text-soft-foreground hover:bg-soft/80"
                     >
                        <Captions className="size-6" />
                     </Button>
                  </RoundControl>
               </div>
            </div>

            {showCaptions ? (
               <aside className="hidden w-[420px] shrink-0 flex-col gap-4 border-l bg-card p-7 md:flex">
                  {captionsCard}
                  {warning ? <div className="mt-auto">{warning}</div> : null}
               </aside>
            ) : null}
         </div>
      </div>
   );
}

function RoundControl({
   label,
   children,
}: {
   label: string;
   children: React.ReactNode;
}) {
   return (
      <div className="flex flex-col items-center gap-2">
         {children}
         <span className="text-xs font-semibold text-muted-foreground">
            {label}
         </span>
      </div>
   );
}
