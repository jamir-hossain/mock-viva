import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Card, EmptyState, PageSkeleton } from "@/components/ui/feedback";
import { formatUsd } from "@/lib/format-usd";
import { getPageAdmin } from "@/lib/page-auth";
import { listCostsQuerySchema } from "@/lib/validation/admin";
import { listCosts } from "@/services/admin/list-costs";
import { Stat } from "../stat";

export const metadata: Metadata = { title: "AI costs · MockTalk Admin" };

type SearchParams = Promise<{ days?: string; cursor?: string }>;

const RANGES = ["7", "30", "90", "all"] as const;
const DAY_MS = 86_400_000;
const PART_LABEL: Record<string, string> = {
  plan: "plan",
  voice: "voice",
  evaluation: "scoring",
};

export default function CostsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <>
      <h1 className="mb-2 text-2xl font-semibold">AI costs</h1>
      <p className="mb-6 max-w-prose text-sm text-foreground/70">
        What each conversation cost in AI services, in US dollars. Each part is
        stored when it happens, so later price changes do not rewrite history.
        The voice part is an estimate from the call length and how long the
        examiner spoke.
      </p>
      <Suspense fallback={<PageSkeleton />}>
        <CostsContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

// One part of a conversation's cost: "-" if it has not happened yet, "not priced" if the model has no
// known price.
function part(value: number | null, name: string, unpriced: string[]) {
  if (value !== null) return formatUsd(value);
  return unpriced.includes(name) ? "not priced" : "-";
}

async function CostsContent({ searchParams }: { searchParams: SearchParams }) {
  await getPageAdmin();
  const raw = await searchParams;
  const range = RANGES.find((r) => r === raw.days) ?? "30";
  const cursor = listCostsQuerySchema.shape.cursor.safeParse(
    raw.cursor || undefined,
  );
  const now = new Date();

  const costs = await listCosts({
    from:
      range === "all"
        ? undefined
        : new Date(now.getTime() - Number(range) * DAY_MS),
    limit: 20,
    cursor: cursor.success ? cursor.data : undefined,
  });
  const { totals } = costs;
  const href = (days: string, next?: string) => {
    const params = new URLSearchParams();
    if (days !== "30") params.set("days", days);
    if (next) params.set("cursor", next);
    const text = params.toString();
    return text ? `/admin/costs?${text}` : "/admin/costs";
  };

  return (
    <div className="space-y-6">
      <nav aria-label="Time range" className="flex gap-2 text-sm">
        {RANGES.map((r) => (
          <Link
            key={r}
            href={href(r)}
            aria-current={r === range ? "page" : undefined}
            className={`rounded-md border px-3 py-1 ${r === range ? "border-foreground bg-foreground text-background" : "border-foreground/20 hover:bg-foreground/5"}`}
          >
            {r === "all" ? "All time" : `${r} days`}
          </Link>
        ))}
      </nav>

      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Total AI cost"
          value={formatUsd(totals.totalUsd)}
          hint={`${totals.sessions} conversations`}
        />
        <Stat
          label="Voice"
          value={formatUsd(totals.voiceUsd)}
          hint={`${totals.minutes} call minutes`}
        />
        <Stat label="Question plans" value={formatUsd(totals.planUsd)} />
        <Stat label="Scoring" value={formatUsd(totals.evaluationUsd)} />
      </ul>
      {totals.unpricedSessions > 0 ? (
        <p role="status" className="text-sm text-foreground/70">
          {totals.unpricedSessions} conversation
          {totals.unpricedSessions === 1 ? "" : "s"} used a model with no known
          price, so the totals are a little low. Add its price to .env (COST_*).
        </p>
      ) : null}

      {costs.items.length === 0 ? (
        <EmptyState title="No conversations in this period">
          A cost is stored for every conversation as soon as its question plan
          is made.
        </EmptyState>
      ) : (
        <div className="relative overflow-x-auto rounded-lg border border-foreground/15">
          <table className="w-full min-w-[46rem] text-left text-sm">
            <thead className="bg-foreground/5 text-xs uppercase text-foreground/60">
              <tr>
                <th scope="col" className="px-4 py-2 font-medium">
                  Conversation
                </th>
                <th scope="col" className="px-4 py-2 text-right font-medium">
                  Plan
                </th>
                <th scope="col" className="px-4 py-2 text-right font-medium">
                  Voice
                </th>
                <th scope="col" className="px-4 py-2 text-right font-medium">
                  Scoring
                </th>
                <th scope="col" className="px-4 py-2 text-right font-medium">
                  Total
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-foreground/10">
              {costs.items.map((s) => (
                <tr key={s.id} className="align-top">
                  <td className="px-4 py-3">
                    <p className="font-medium">
                      {s.user ? s.user.name : "Deleted user"}
                      <span className="ml-2 text-xs font-normal text-foreground/60">
                        {s.createdAt.toLocaleDateString("en-GB")}
                      </span>
                    </p>
                    <p className="text-xs text-foreground/60">
                      {s.user ? `${s.user.email} · ` : ""}
                      {s.mode}, {s.language}, {s.minutes} min, {s.status}
                    </p>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    {part(s.planUsd, "plan", s.unpriced)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    {part(s.voiceUsd, "voice", s.unpriced)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    {part(s.evaluationUsd, "evaluation", s.unpriced)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-medium">
                    {formatUsd(s.totalUsd)}
                    {s.unpriced.length > 0 ? (
                      <span className="block text-xs font-normal text-foreground/60">
                        without{" "}
                        {s.unpriced.map((p) => PART_LABEL[p]).join(", ")}
                      </span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {costs.nextCursor ? (
        <Link
          href={href(range, costs.nextCursor)}
          className="inline-block text-sm underline"
        >
          More conversations
        </Link>
      ) : null}
      <Card className="text-xs text-foreground/60">
        A dash means that part has not happened yet (for example scoring, while
        the report is still being made).
      </Card>
    </div>
  );
}
