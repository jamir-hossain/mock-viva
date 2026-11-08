import { Suspense } from "react";
import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { Card, EmptyState, PageSkeleton } from "@/components/ui/feedback";
import { getPageUser } from "@/lib/page-auth";
import { getProgress } from "@/services/progress/get-progress";
import { Bars } from "./bars";

export const metadata: Metadata = { title: "Progress · MockTalk" };

const day = (d: Date) => d.toLocaleDateString("en-GB");

export default function ProgressPage() {
  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold">Progress</h1>
      <Suspense fallback={<PageSkeleton />}>
        <ProgressContent />
      </Suspense>
    </>
  );
}

async function ProgressContent() {
  const user = await getPageUser();
  const { scoreHistory, topics } = await getProgress(user.id);

  if (scoreHistory.length === 0) {
    return (
      <EmptyState title="No finished sessions yet">
        <p className="mb-3">
          Your scores and topics appear here after your first scored call.
        </p>
        <ButtonLink href="/sessions/new">Start a session</ButtonLink>
      </EmptyState>
    );
  }

  const first = day(scoreHistory[0].date);
  const last = day(scoreHistory[scoreHistory.length - 1].date);
  const pace = scoreHistory.filter((s) => s.wordsPerMinute !== null);
  const weak = topics.filter((t) => t.rollingScore < 6);

  return (
    <div className="space-y-10">
      <section aria-labelledby="score-heading" className="space-y-3">
        <h2 id="score-heading" className="text-lg font-medium">
          Score per session
        </h2>
        <Card>
          <Bars
            label="Overall score per session"
            max={100}
            unit="points"
            first={first}
            last={last}
            bars={scoreHistory.map((s) => ({
              key: s.sessionId,
              value: s.overallScore,
              title: `${day(s.date)}: ${s.overallScore}/100`,
            }))}
          />
        </Card>
      </section>

      <section aria-labelledby="pace-heading" className="space-y-3">
        <h2 id="pace-heading" className="text-lg font-medium">
          Speaking pace
        </h2>
        {pace.length < 2 ? (
          <EmptyState title="Not enough data yet">
            The pace trend needs at least two sessions with enough speech.
          </EmptyState>
        ) : (
          <Card>
            <Bars
              label="Words per minute per session"
              max={Math.max(200, ...pace.map((s) => s.wordsPerMinute ?? 0))}
              unit="words/min"
              first={day(pace[0].date)}
              last={day(pace[pace.length - 1].date)}
              bars={pace.map((s) => ({
                key: s.sessionId,
                value: s.wordsPerMinute,
                title: `${day(s.date)}: ${s.wordsPerMinute} words/min`,
              }))}
            />
            <p className="mt-2 text-xs text-foreground/60">
              A clear pace for speaking is about 110 to 160 words a minute.
            </p>
          </Card>
        )}
      </section>

      <section aria-labelledby="topics-heading" className="space-y-3">
        <h2 id="topics-heading" className="text-lg font-medium">
          Topics
        </h2>
        {topics.length === 0 ? (
          <EmptyState title="No topic scores yet">
            Topics are scored from the questions asked in your sessions.
          </EmptyState>
        ) : (
          <>
            {weak.length > 0 ? (
              <p className="text-sm text-foreground/70">
                {weak.length} topic{weak.length === 1 ? "" : "s"} below 6 out of
                10. Your next session on the same material brings them back.
              </p>
            ) : null}
            <ul className="divide-y divide-foreground/10 rounded-lg border border-foreground/15">
              {topics.map((t) => (
                <li
                  key={`${t.materialTitle}/${t.topic}`}
                  className="space-y-1 px-4 py-3 text-sm"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-medium">{t.topic}</span>
                    <span className="text-foreground/70">
                      {t.rollingScore}/10 · practiced {day(t.lastPracticedAt)}
                    </span>
                  </div>
                  <div
                    role="img"
                    aria-label={`${t.topic}: ${t.rollingScore} out of 10`}
                    className="h-2 w-full overflow-hidden rounded-full bg-foreground/10"
                  >
                    <div
                      className={`h-full ${t.rollingScore < 6 ? "bg-red-600/70" : "bg-foreground/70"}`}
                      style={{ width: `${t.rollingScore * 10}%` }}
                    />
                  </div>
                  {t.materialTitle ? (
                    <p className="text-xs text-foreground/60">
                      {t.materialTitle}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
