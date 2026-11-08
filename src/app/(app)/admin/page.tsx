import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Card, EmptyState, PageSkeleton } from "@/components/ui/feedback";
import { getPageAdmin } from "@/lib/page-auth";
import { listAdminUsersQuerySchema } from "@/lib/validation/admin";
import { getUsage } from "@/services/admin/get-usage";
import { listUsers } from "@/services/admin/list-users";
import { listDisputes } from "@/services/admin/list-disputes";
import { DisputeActions } from "./dispute-actions";
import { UsageChart } from "./usage-chart";
import { UserRowActions } from "./user-row-actions";

export const metadata: Metadata = { title: "Admin · MockTalk" };

type SearchParams = Promise<{ q?: string; cursor?: string; days?: string }>;

const RANGES = [7, 30, 90] as const;
const DAY_MS = 86_400_000;
const number = (n: number) => n.toLocaleString("en-GB");

export default function AdminPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold">Admin</h1>
      <Suspense fallback={<PageSkeleton />}>
        <AdminContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function AdminContent({ searchParams }: { searchParams: SearchParams }) {
  const admin = await getPageAdmin();
  const raw = await searchParams;
  // Each value is checked on its own, so one bad value (a stale cursor) does not drop the others.
  const q = listAdminUsersQuerySchema.shape.q.safeParse(raw.q || undefined);
  const cursor = listAdminUsersQuerySchema.shape.cursor.safeParse(
    raw.cursor || undefined,
  );
  const query = {
    q: q.success ? q.data : undefined,
    cursor: cursor.success ? cursor.data : undefined,
  };
  const days = RANGES.find((r) => String(r) === raw.days) ?? 30;

  const now = new Date();
  const [usage, users, disputes] = await Promise.all([
    getUsage({ from: new Date(now.getTime() - days * DAY_MS) }, now),
    listUsers({ ...query, limit: 20 }),
    listDisputes({ status: "open", limit: 20 }),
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

  const keep = (extra: Record<string, string>) => {
    const params = new URLSearchParams();
    if (query.q) params.set("q", query.q);
    if (days !== 30) params.set("days", String(days));
    for (const [k, v] of Object.entries(extra)) params.set(k, v);
    const text = params.toString();
    return text ? `/admin?${text}` : "/admin";
  };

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
                href={keep({ days: String(r) })}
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
            label="Estimated cost"
            value={
              usage.estimatedCostUsd === null
                ? "Not set"
                : `$${usage.estimatedCostUsd.toFixed(2)}`
            }
            hint={
              usage.estimatedCostUsd === null
                ? "Put prices in .env (COST_*) to see it"
                : undefined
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

      <section aria-labelledby="disputes-heading" className="space-y-4">
        <h2 id="disputes-heading" className="text-lg font-medium">
          Score disputes
          {disputes.items.length > 0 ? (
            <span className="ml-2 rounded-full bg-foreground/10 px-2 py-0.5 text-xs">
              {disputes.items.length}
              {disputes.nextCursor ? "+" : ""} open
            </span>
          ) : null}
        </h2>
        {disputes.items.length === 0 ? (
          <EmptyState title="No open disputes">
            Students can flag a question score from their report.
          </EmptyState>
        ) : (
          <ul className="space-y-3">
            {disputes.items.map((d) => (
              <li key={d.id}>
                <Card className="space-y-2 p-4 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <p className="font-medium">
                      {d.question ?? "Question no longer available"}
                    </p>
                    <DisputeActions id={d.id} status={d.status} />
                  </div>
                  <p className="text-xs text-foreground/60">
                    {d.topic ? `${d.topic} · ` : ""}
                    AI score {d.score ?? "?"}/10 ·{" "}
                    {d.user
                      ? `${d.user.name} (${d.user.email})`
                      : "deleted user"}{" "}
                    · {d.createdAt.toLocaleDateString("en-GB")}
                  </p>
                  {d.feedback ? (
                    <p className="text-foreground/70">
                      <span className="font-medium">AI feedback:</span>{" "}
                      {d.feedback}
                    </p>
                  ) : null}
                  <p>
                    <span className="font-medium">Student says:</span>{" "}
                    {d.comment}
                  </p>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="users-heading" className="space-y-4">
        <h2 id="users-heading" className="text-lg font-medium">
          Users
        </h2>
        <form action="/admin" method="get" role="search" className="flex gap-2">
          {days !== 30 ? (
            <input type="hidden" name="days" value={days} />
          ) : null}
          <label htmlFor="user-search" className="sr-only">
            Search users by name or email
          </label>
          <input
            id="user-search"
            name="q"
            defaultValue={query.q ?? ""}
            placeholder="Search name or email"
            maxLength={100}
            className="min-w-0 flex-1 rounded-md border border-foreground/20 bg-background px-3 py-2 text-sm sm:max-w-sm"
          />
          <button
            type="submit"
            className="rounded-md border border-foreground/20 px-4 py-2 text-sm font-medium hover:bg-foreground/5"
          >
            Search
          </button>
        </form>

        {users.items.length === 0 ? (
          <EmptyState title={query.q ? "No users match" : "No users yet"}>
            {query.q ? (
              <Link href={keep({ q: "" })} className="underline">
                Clear the search
              </Link>
            ) : null}
          </EmptyState>
        ) : (
          <div className="relative overflow-x-auto rounded-lg border border-foreground/15">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="bg-foreground/5 text-xs uppercase text-foreground/60">
                <tr>
                  <th scope="col" className="px-4 py-2 font-medium">
                    User
                  </th>
                  <th scope="col" className="px-4 py-2 font-medium">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-2 font-medium">
                    Minutes used
                  </th>
                  <th scope="col" className="px-4 py-2 font-medium">
                    Manage
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-foreground/10">
                {users.items.map((u) => (
                  <tr key={u.id} className="align-top">
                    <td className="px-4 py-3">
                      <p className="font-medium">{u.name}</p>
                      <p className="break-all text-xs text-foreground/60">
                        {u.email}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="capitalize">{u.role}</span>
                      {u.isDisabled ? (
                        <span className="ml-2 rounded-full bg-red-600/10 px-2 py-0.5 text-xs text-red-800 dark:text-red-300">
                          Disabled
                        </span>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {u.minutesUsed} / {u.allowance}
                    </td>
                    <td className="px-4 py-3">
                      <UserRowActions
                        id={u.id}
                        name={u.name}
                        allowance={u.allowance}
                        isDisabled={u.isDisabled}
                        role={u.role}
                        isSelf={u.id === admin.id}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {users.nextCursor ? (
          <Link
            href={keep({ cursor: users.nextCursor })}
            className="inline-block text-sm underline"
          >
            More users
          </Link>
        ) : null}
      </section>
    </div>
  );
}

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <li>
      <Card className="h-full p-4">
        <p className="text-xs text-foreground/60">{label}</p>
        <p className="text-2xl font-semibold">{value}</p>
        {hint ? <p className="text-xs text-foreground/60">{hint}</p> : null}
      </Card>
    </li>
  );
}
