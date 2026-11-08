import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Card, EmptyState, PageSkeleton } from "@/components/ui/feedback";
import { getPageAdmin } from "@/lib/page-auth";
import { listDisputesQuerySchema } from "@/lib/validation/disputes";
import { listDisputes } from "@/services/admin/list-disputes";
import { DisputeActions } from "../dispute-actions";

export const metadata: Metadata = { title: "Disputes · MockTalk Admin" };

type SearchParams = Promise<{ status?: string; cursor?: string }>;

export default function DisputesPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold">Score disputes</h1>
      <Suspense fallback={<PageSkeleton />}>
        <DisputesContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function DisputesContent({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await getPageAdmin();
  const raw = await searchParams;
  // Each value is checked on its own, so one bad value (a stale cursor) does not drop the other.
  const status = listDisputesQuerySchema.shape.status.safeParse(raw.status);
  const cursor = listDisputesQuerySchema.shape.cursor.safeParse(
    raw.cursor || undefined,
  );
  const current = status.success && status.data ? status.data : "open";
  const disputes = await listDisputes({
    status: current,
    limit: 20,
    cursor: cursor.success ? cursor.data : undefined,
  });

  return (
    <div className="space-y-4">
      <nav aria-label="Filter by status" className="flex gap-2 text-sm">
        {(["open", "reviewed"] as const).map((s) => (
          <Link
            key={s}
            href={
              s === "open" ? "/admin/disputes" : `/admin/disputes?status=${s}`
            }
            aria-current={s === current ? "page" : undefined}
            className={`rounded-md border px-3 py-1 capitalize ${s === current ? "border-foreground bg-foreground text-background" : "border-foreground/20 hover:bg-foreground/5"}`}
          >
            {s}
          </Link>
        ))}
      </nav>

      {disputes.items.length === 0 ? (
        <EmptyState title={`No ${current} disputes`}>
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
                  {d.user ? `${d.user.name} (${d.user.email})` : "deleted user"}{" "}
                  · {d.createdAt.toLocaleDateString("en-GB")}
                </p>
                {d.feedback ? (
                  <p className="text-foreground/70">
                    <span className="font-medium">AI feedback:</span>{" "}
                    {d.feedback}
                  </p>
                ) : null}
                <p>
                  <span className="font-medium">Student says:</span> {d.comment}
                </p>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {disputes.nextCursor ? (
        <Link
          href={`/admin/disputes?${current === "open" ? "" : `status=${current}&`}cursor=${disputes.nextCursor}`}
          className="inline-block text-sm underline"
        >
          More disputes
        </Link>
      ) : null}
    </div>
  );
}
