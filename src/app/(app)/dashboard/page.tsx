import { Suspense } from "react";
import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { Card, EmptyState, PageSkeleton } from "@/components/ui/feedback";
import { getPageUser } from "@/lib/page-auth";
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
        <ButtonLink href="/materials/new" variant="secondary">
          Add study material
        </ButtonLink>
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
              <li
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
              >
                <span className="font-medium capitalize">
                  {s.mode} · {s.language === "bn" ? "Bangla" : "English"} ·{" "}
                  {s.durationSec / 60} min
                </span>
                <span className="text-foreground/70">
                  {s.status}
                  {s.overallScore !== null
                    ? ` · ${s.overallScore}/100`
                    : ""} · {s.createdAt.toLocaleDateString("en-GB")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
