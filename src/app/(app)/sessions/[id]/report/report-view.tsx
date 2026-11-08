"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Alert, Card } from "@/components/ui/feedback";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { speakingTips, type SpeakingMetrics } from "@/lib/speaking";
import { DisputeForm } from "./dispute-form";
import { RecordingPlayer } from "./recording-player";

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
    speaker: "examiner" | "student";
    text: string;
    startedAtMs: number;
    unclear: boolean;
  }[];
  recordingAvailable: boolean;
  createdAt: string | null;
};
type State =
  | { kind: "loading" }
  | { kind: "evaluating" }
  | { kind: "ready"; report: Report }
  | { kind: "failed" }
  | { kind: "unavailable"; message: string };

const POLL_MS = 3000;

export function ReportView({ id }: { id: string }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "loading" });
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
        if ("overallScore" in body)
          return setState({ kind: "ready", report: body });
        setState({ kind: "evaluating" });
        timer = setTimeout(poll, POLL_MS);
      } catch (err) {
        if (stopped) return;
        if (
          err instanceof ApiClientError &&
          err.status === 409 &&
          err.fields.status === "failed"
        ) {
          return setState({ kind: "failed" });
        }
        if (err instanceof ApiClientError && err.status === 0) {
          // A dropped connection: keep trying quietly.
          timer = setTimeout(poll, POLL_MS);
          return;
        }
        setState({
          kind: "unavailable",
          message:
            err instanceof ApiClientError
              ? err.message
              : "Could not load the report",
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
      await apiFetch(`/api/sessions/${id}/evaluate`, { method: "POST" });
      setState({ kind: "evaluating" });
      setAttempt((n) => n + 1);
    } catch (err) {
      setRetryError(
        err instanceof ApiClientError ? err.message : "Could not retry",
      );
    } finally {
      setRetrying(false);
    }
  }, [id]);

  if (state.kind === "loading") return <p role="status">Loading report…</p>;

  if (state.kind === "evaluating") {
    return (
      <div role="status" className="space-y-2">
        <h1 className="text-2xl font-semibold">Preparing your report…</h1>
        <p className="text-sm text-foreground/70">
          The examiner is scoring your answers. This usually takes under a
          minute.
        </p>
      </div>
    );
  }

  if (state.kind === "failed") {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">Report</h1>
        <Alert>
          The report could not be created. Your answers are saved, so you can
          try again.
        </Alert>
        {retryError ? <Alert>{retryError}</Alert> : null}
        <Button onClick={retry} disabled={retrying}>
          {retrying ? "Retrying…" : "Retry report"}
        </Button>
      </div>
    );
  }

  if (state.kind === "unavailable") {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">Report</h1>
        <Alert>{state.message}</Alert>
        <Button variant="secondary" onClick={() => router.refresh()}>
          Reload
        </Button>
      </div>
    );
  }

  const { report } = state;
  const asked = report.questionResults.filter((q) => q.asked);
  const notAsked = report.questionResults.length - asked.length;

  return (
    <div className="space-y-8">
      <p className="hidden text-xs text-foreground/60 print:block">
        MockTalk practice report
        {report.createdAt
          ? ` · ${new Date(report.createdAt).toLocaleDateString("en-GB")}`
          : ""}
      </p>
      <div className="flex items-end gap-4">
        <h1 className="text-2xl font-semibold">Your report</h1>
        <p
          aria-label={`Overall score ${report.overallScore} out of 100`}
          className="ml-auto text-4xl font-semibold"
        >
          {report.overallScore}
          <span className="text-lg text-foreground/60">/100</span>
        </p>
      </div>

      <p>{report.summary}</p>

      <div className="print:hidden">
        <Button variant="secondary" onClick={() => window.print()}>
          Download as PDF
        </Button>
        <p className="mt-1 text-xs text-foreground/60">
          Opens your browser&apos;s print window: choose &quot;Save as
          PDF&quot;.
        </p>
      </div>

      {report.recordingAvailable ? (
        <div className="print:hidden">
          <RecordingPlayer id={id} />
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <h2 className="mb-2 font-medium">Strengths</h2>
          <List items={report.strengths} empty="None noted." />
        </Card>
        <Card>
          <h2 className="mb-2 font-medium">What to improve</h2>
          <List items={report.improvements} empty="None noted." />
        </Card>
      </div>

      {report.speakingMetrics ? (
        <section aria-labelledby="speaking-heading" className="space-y-3">
          <h2 id="speaking-heading" className="text-lg font-medium">
            How you spoke
          </h2>
          <ul className="grid gap-3 sm:grid-cols-3">
            {speakingTips(report.speakingMetrics).map((t) => (
              <li key={t.label}>
                <Card className="h-full space-y-1 p-4">
                  <p className="text-xs text-foreground/60">{t.label}</p>
                  <p className="text-lg font-semibold">{t.value}</p>
                  <p className="text-xs text-foreground/70">{t.tip}</p>
                </Card>
              </li>
            ))}
          </ul>
          <p className="text-xs text-foreground/60">
            Worked out from the transcript and its timing, so treat it as a
            guide. It does not change your score.
          </p>
        </section>
      ) : null}

      <section aria-labelledby="questions-heading" className="space-y-3">
        <h2 id="questions-heading" className="text-lg font-medium">
          Question by question
        </h2>
        {asked.length === 0 ? (
          <p className="text-sm text-foreground/70">
            No questions were asked in this session.
          </p>
        ) : null}
        {asked.map((q, i) => (
          <Card key={q.questionId} className="space-y-2 break-inside-avoid">
            <div className="flex items-start justify-between gap-3">
              <p className="font-medium">
                {i + 1}. {q.question ?? q.questionId}
              </p>
              <p className="shrink-0 text-sm font-semibold">{q.score}/10</p>
            </div>
            {q.topic ? (
              <p className="text-xs text-foreground/60">{q.topic}</p>
            ) : null}
            {q.feedback ? <p className="text-sm">{q.feedback}</p> : null}
            <div className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <p className="font-medium text-green-800 dark:text-green-300">
                  Covered
                </p>
                <List items={q.coveredPoints} empty="Nothing." />
              </div>
              <div>
                <p className="font-medium text-red-800 dark:text-red-300">
                  Missed
                </p>
                <List items={q.missedPoints} empty="Nothing missed." />
              </div>
            </div>
            <div className="print:hidden">
              <DisputeForm
                reportId={report.id}
                questionId={q.questionId}
                alreadyFlagged={report.disputedQuestionIds.includes(
                  q.questionId,
                )}
              />
            </div>
          </Card>
        ))}
        {notAsked > 0 ? (
          <p className="text-xs text-foreground/60">
            {notAsked} planned question{notAsked === 1 ? " was" : "s were"} not
            reached. They do not lower your score.
          </p>
        ) : null}
      </section>

      <section aria-labelledby="transcript-heading" className="print:hidden">
        <details className="rounded-lg border border-foreground/15 p-4">
          <summary
            id="transcript-heading"
            className="cursor-pointer text-lg font-medium"
          >
            Transcript ({report.transcript.length} turns)
          </summary>
          {report.transcript.length === 0 ? (
            <p className="mt-3 text-sm text-foreground/60">
              No transcript was saved for this session.
            </p>
          ) : (
            <ol className="mt-3 space-y-3 text-sm">
              {report.transcript.map((turn) => (
                <li key={turn.seq} className="flex gap-3">
                  <span className="w-20 shrink-0 text-xs text-foreground/60">
                    {clock(turn.startedAtMs)}
                  </span>
                  <p>
                    <span className="font-medium">
                      {turn.speaker === "examiner" ? "Examiner" : "You"}:
                    </span>{" "}
                    {turn.unclear ? (
                      <span className="italic text-foreground/60">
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
        </details>
      </section>
    </div>
  );
}

// 75000 -> "1:15"
function clock(ms: number) {
  const total = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function List({ items, empty }: { items: string[]; empty: string }) {
  if (items.length === 0)
    return <p className="text-sm text-foreground/60">{empty}</p>;
  return (
    <ul className="ml-4 list-disc space-y-1 text-sm">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}
