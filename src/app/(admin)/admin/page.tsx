import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Card, EmptyState, PageSkeleton } from "@/components/ui/feedback";
import { formatUsd } from "@/lib/format-usd";
import { getPageAdmin } from "@/lib/page-auth";
import { getUsage } from "@/services/admin/get-usage";
import { listDisputes } from "@/services/admin/list-disputes";
import { Stat } from "./stat";
import { UsageChart } from "./usage-chart";

export const metadata: Metadata = { title: "Admin · MockTalk" };

type SearchParams = Promise<{ days?: string }>;

const RANGES = [7, 30, 90] as const;
const DAY_MS = 86_400_000;
const number = (n: number) => n.toLocaleString("en-GB");

export default function AdminOverviewPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold">Overview</h1>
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
  const [usage, disputes] = await Promise.all([
    getUsage({ from: new Date(now.getTime() - days * DAY_MS) }, now),
    listDisputes({ status: "open", limit: 50 }),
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

  const rangeHref = (r: number) => (r === 30 ? "/admin" : `/admin?days=${r}`);

  return (
    <div className="space-y-10">
      <section aria-labelledby="usage-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="usage-heading" className="text-lg font-medium">
            Usage, last {days} days
          </h2>
          <nav aria-label="Time range" className="flex gap-2 text-sm">
            {RANGES.map((r) => (
              <Link
                key={r}
                href={rangeHref(r)}
                aria-current={r === days ? "page" : undefined}
                className={`rounded-md border px-3 py-1 ${r === days ? "border-foreground bg-foreground text-background" : "border-foreground/20 hover:bg-foreground/5"}`}
              >
                {r} days
              </Link>
            ))}
          </nav>
        </div>

        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Sessions" value={number(usage.totalSessions)} />
          <Stat label="Call minutes" value={number(usage.totalMinutes)} />
          <Stat label="Failed sessions" value={number(usage.failedSessions)} />
          <Stat
            label="AI cost"
            value={
              usage.sessionsWithCost === 0
                ? "None yet"
                : formatUsd(usage.aiCostUsd)
            }
            hint={
              usage.sessionsWithCost === 0
                ? "Stored for every conversation"
                : `${usage.sessionsWithCost} conversations, see AI costs`
            }
          />
        </ul>

        {usage.totalSessions === 0 ? (
          <EmptyState title="No sessions in this period">
            Sessions appear here once students start practicing.
          </EmptyState>
        ) : (
          <Card>
            <UsageChart days={chartDays} />
          </Card>
        )}

        {usage.voice.length > 0 || usage.llm.inputTokens > 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="space-y-2">
              <h3 className="text-sm font-medium">Voice</h3>
              <ul className="space-y-1 text-sm">
                {usage.voice.map((v) => (
                  <li
                    key={`${v.provider}/${v.model}`}
                    className="flex justify-between gap-3"
                  >
                    <span className="break-all">
                      {v.provider} · {v.model}
                    </span>
                    <span className="whitespace-nowrap text-foreground/70">
                      {number(v.minutes)} min · {v.sessions}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-foreground/60">
                Languages:{" "}
                {Object.entries(usage.byLanguage)
                  .map(([l, n]) => `${l} ${n}`)
                  .join(", ") || "none"}
              </p>
            </Card>
            <Card className="space-y-2">
              <h3 className="text-sm font-medium">Text AI tokens</h3>
              <p className="text-sm">
                {number(usage.llm.inputTokens)} in ·{" "}
                {number(usage.llm.outputTokens)} out
              </p>
              <ul className="space-y-1 text-xs text-foreground/70">
                {[
                  ...usage.llm.plan.map((r) => ({ ...r, step: "plan" })),
                  ...usage.llm.evaluation.map((r) => ({
                    ...r,
                    step: "evaluation",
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
                      {number(r.inputTokens)} / {number(r.outputTokens)}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="attention-heading" className="space-y-3">
        <h2 id="attention-heading" className="text-lg font-medium">
          Needs attention
        </h2>
        {disputes.items.length === 0 ? (
          <EmptyState title="Nothing waiting">
            No open score disputes.
          </EmptyState>
        ) : (
          <Card className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm">
              <span className="font-medium">
                {disputes.items.length}
                {disputes.nextCursor ? "+" : ""} open score dispute
                {disputes.items.length === 1 ? "" : "s"}
              </span>{" "}
              from students.
            </p>
            <Link href="/admin/disputes" className="text-sm underline">
              Review disputes
            </Link>
          </Card>
        )}
      </section>
    </div>
  );
}
