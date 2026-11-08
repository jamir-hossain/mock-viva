import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { StatusBadge } from "@/components/status-badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, EmptyState, PageSkeleton } from "@/components/ui/feedback";
import { getPageUser } from "@/lib/page-auth";
import { LANGUAGE_LABEL, MODE_LABEL, minutes } from "@/lib/session-labels";
import { listSessions } from "@/services/sessions/list-sessions";
import { getMe } from "@/services/users/get-me";

export const metadata: Metadata = { title: "Dashboard · MockTalk" };

export default function DashboardPage() {
  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold">Dashboard</h1>
      <Suspense fallback={<PageSkeleton />}>
        <DashboardContent />
      </Suspense>
    </>
  );
}

async function DashboardContent() {
  const user = await getPageUser();
  const [me, recent] = await Promise.all([
    getMe(user.id),
    listSessions(user.id, { limit: 5 }),
  ]);

  return (
    <div className="space-y-8">
      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-foreground/60">
            Practice minutes left this month
          </p>
          <p className="text-3xl font-semibold">{me.minutesLeft}</p>
          <p className="text-xs text-foreground/60">
            Resets on {me.periodEndsAt.toLocaleDateString("en-GB")}
          </p>
        </div>
        <div className="flex gap-3">
          <ButtonLink href="/sessions/new">New session</ButtonLink>
          <ButtonLink href="/materials/new" variant="secondary">
            Add material
          </ButtonLink>
        </div>
      </Card>

      <section aria-labelledby="recent-heading">
        <h2 id="recent-heading" className="mb-3 text-lg font-medium">
          Recent sessions
        </h2>
        {recent.items.length === 0 ? (
          <EmptyState title="No sessions yet">
            Add a study material first, then start your first practice call.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-foreground/10 rounded-lg border border-foreground/15">
            {recent.items.map((s) => (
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
      </section>
    </div>
  );
}
