"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Alert, Card } from "@/components/ui/feedback";
import { callApi, requestMicrophone } from "@/lib/call/call-api";
import { CallController } from "@/lib/call/call-controller";
import { formatClock } from "@/lib/call/format";
import { LANGUAGE_LABEL, MODE_LABEL, minutes } from "@/lib/session-labels";
import { createVoiceClient } from "@/lib/voice/client";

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
    state.phase === "starting" ||
    state.phase === "live" ||
    state.phase === "ending";
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  // A normal ending goes straight to the report; an ending with a notice waits for the student.
  useEffect(() => {
    if (state.phase !== "ended" || state.message) return;
    // A little longer when the recording could not be saved, so the notice can be read.
    const timer = setTimeout(
      () => router.push(`/sessions/${sessionId}/report`),
      state.recording === "failed" ? 4000 : 1200,
    );
    return () => clearTimeout(timer);
  }, [state.phase, state.message, state.recording, router, sessionId]);

  function onEnd() {
    if (window.confirm("End the call now? You will get your report."))
      void controller.end("student_ended");
  }

  const title = `${MODE_LABEL[mode]} · ${LANGUAGE_LABEL[language]} · ${minutes(durationSec)}`;

  if (state.phase === "idle") {
    return (
      <div className="max-w-xl space-y-5">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {state.message ? <Alert>{state.message}</Alert> : null}
        <Card className="space-y-3 text-sm">
          <p>
            When you press Start, your browser asks to use the microphone, then
            the examiner greets you and asks the first question.
          </p>
          <ul className="ml-4 list-disc space-y-1 text-foreground/80">
            <li>
              Use headphones if you can: it stops the examiner&apos;s voice
              being picked up by the microphone.
            </li>
            <li>You can interrupt the examiner at any time.</li>
            <li>
              The call ends by itself after {minutes(durationSec)}; a warning is
              given one minute before.
            </li>
            <li>
              Needs a secure page (https or localhost) and an internet
              connection.
            </li>
          </ul>
        </Card>
        <div className="flex gap-3">
          <Button onClick={() => void controller.start()}>Start call</Button>
          <Link
            href={`/sessions/${sessionId}`}
            className="self-center text-sm underline"
          >
            Back
          </Link>
        </div>
      </div>
    );
  }

  if (state.phase === "ended" || state.phase === "error") {
    return (
      <div className="max-w-xl space-y-4" role="status">
        <h1 className="text-2xl font-semibold">
          {state.phase === "error" ? "Something went wrong" : "Call finished"}
        </h1>
        {state.message ? (
          <Alert tone={state.phase === "error" ? "error" : "info"}>
            {state.message}
          </Alert>
        ) : null}
        {state.recording === "failed" ? (
          <Alert>
            Your recording could not be saved. Your report is not affected.
          </Alert>
        ) : null}
        {state.unsavedTurns > 0 ? (
          <Alert>
            Some of your last answers could not be saved ({state.unsavedTurns}).
          </Alert>
        ) : null}
        {!state.message ? (
          <p className="text-sm text-foreground/70">Preparing your report…</p>
        ) : null}
        <div className="flex gap-3">
          <Link href={`/sessions/${sessionId}/report`} className="underline">
            View report
          </Link>
          <Link href={`/sessions/${sessionId}`} className="underline">
            Session page
          </Link>
        </div>
      </div>
    );
  }

  const reconnecting = state.connection === "reconnecting";
  const speaker = state.caption?.speaker === "examiner" ? "Examiner" : "You";

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">{title}</h1>
        <span
          className={`rounded-full px-3 py-1 text-xs font-medium ${state.phase === "live" && !reconnecting ? "bg-green-600/15 text-green-800 dark:text-green-300" : "bg-foreground/10"}`}
        >
          {state.phase === "starting"
            ? "Connecting…"
            : state.phase === "ending"
              ? state.recording === "saving"
                ? "Saving your recording…"
                : "Saving…"
              : reconnecting
                ? "Reconnecting…"
                : "Live"}
        </span>
      </div>

      {state.recording === "on" ? (
        <p className="flex items-center justify-center gap-2 text-sm text-red-700 dark:text-red-400">
          <span
            aria-hidden
            className="inline-block size-2.5 rounded-full bg-red-600"
          />
          Recording
        </p>
      ) : null}

      <p
        role="timer"
        aria-label="Time left"
        className="text-center text-6xl font-semibold tabular-nums"
      >
        {state.remainingSec === null ? "–:––" : formatClock(state.remainingSec)}
      </p>

      <div
        aria-live="polite"
        aria-label="Captions"
        className="min-h-32 rounded-lg border border-foreground/15 p-5 text-xl leading-relaxed"
      >
        {state.caption ? (
          <>
            <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-foreground/60">
              {speaker}
            </span>
            {state.caption.text}
          </>
        ) : (
          <span className="text-foreground/50">
            Captions appear here. Say hello when the examiner greets you.
          </span>
        )}
      </div>

      <div className="flex justify-center gap-3">
        <Button
          variant="secondary"
          aria-pressed={state.muted}
          onClick={() => controller.setMuted(!state.muted)}
          disabled={state.phase !== "live"}
        >
          {state.muted ? "Unmute microphone" : "Mute microphone"}
        </Button>
        <Button
          variant="danger"
          onClick={onEnd}
          disabled={state.phase === "ending"}
        >
          End call
        </Button>
      </div>
      {state.muted ? (
        <p className="text-center text-sm text-foreground/70">
          The examiner cannot hear you while you are muted.
        </p>
      ) : null}
    </div>
  );
}
