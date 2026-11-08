import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { StatusBadge } from "@/components/status-badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, PageSkeleton } from "@/components/ui/feedback";
import { SESSION_STATUSES } from "@/lib/constants";
import { getPageUser } from "@/lib/page-auth";
import {
  LANGUAGE_LABEL,
  MODE_LABEL,
  STATUS_LABEL,
  minutes,
} from "@/lib/session-labels";
import { listSessionsQuerySchema } from "@/lib/validation/sessions";
import { listSessions } from "@/services/sessions/list-sessions";

export const metadata: Metadata = { title: "History · MockTalk" };

type SearchParams = Promise<{ status?: string; cursor?: string }>;

export default function HistoryPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <>
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">History</h1>
        <ButtonLink href="/sessions/new">New session</ButtonLink>
      </div>
      <Suspense fallback={<PageSkeleton />}>
        <HistoryContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const FILTERS = ["completed", "failed", "cancelled", "ready"] as const;

async function HistoryContent({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await getPageUser();
  const raw = await searchParams;
  // Bad query values fall back to "all, first page" instead of an error page.
  const parsed = listSessionsQuerySchema.safeParse(raw);
  const query = parsed.success ? parsed.data : { limit: 20 };
  const status = SESSION_STATUSES.find((s) => s === query.status);

  const { items, nextCursor } = await listSessions(user.id, {
    limit: 20,
    status,
    cursor: query.cursor,
  });

  return (
    <div className="space-y-4">
      <nav
        aria-label="Filter by status"
        className="flex flex-wrap gap-2 text-sm"
      >
        <FilterLink href="/history" active={!status} label="All" />
        {FILTERS.map((f) => (
          <FilterLink
            key={f}
            href={`/history?status=${f}`}
            active={status === f}
            label={STATUS_LABEL[f]}
          />
        ))}
      </nav>

      {items.length === 0 ? (
        <EmptyState
          title={status ? "No sessions with this status" : "No sessions yet"}
        >
          {status ? (
            <Link href="/history" className="underline">
              Show all sessions
            </Link>
          ) : (
            "Create a session to start practicing."
          )}
        </EmptyState>
      ) : (
        <ul className="divide-y divide-foreground/10 rounded-lg border border-foreground/15">
          {items.map((s) => (
            <li key={s.id}>
              <Link
                href={`/sessions/${s.id}`}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm hover:bg-foreground/5"
              >
                <span className="font-medium">
                  {MODE_LABEL[s.mode]} · {LANGUAGE_LABEL[s.language]} ·{" "}
                  {minutes(s.durationSec)}
                </span>
                <span className="flex items-center gap-3 text-foreground/70">
                  {s.overallScore !== null ? (
                    <span className="font-medium text-foreground">
                      {s.overallScore}/100
                    </span>
                  ) : null}
                  <StatusBadge status={s.status} />
                  <span>{s.createdAt.toLocaleDateString("en-GB")}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {nextCursor ? (
        <Link
          href={`/history?${status ? `status=${status}&` : ""}cursor=${nextCursor}`}
          className="inline-block text-sm underline"
        >
          Older sessions
        </Link>
      ) : null}
    </div>
  );
}

function FilterLink({
  href,
  active,
  label,
}: {
  href: string;
  active: boolean;
  label: string;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`rounded-full border px-3 py-1 ${active ? "border-foreground bg-foreground text-background" : "border-foreground/20 hover:bg-foreground/5"}`}
    >
      {label}
    </Link>
  );
}
