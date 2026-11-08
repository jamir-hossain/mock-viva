import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { StatusBadge } from "@/components/status-badge";
import { ButtonLink } from "@/components/ui/button";
import { Alert, Card, PageSkeleton } from "@/components/ui/feedback";
import { ApiError } from "@/lib/errors";
import { getPageUser } from "@/lib/page-auth";
import { LANGUAGE_LABEL, MODE_LABEL, minutes } from "@/lib/session-labels";
import { getSession } from "@/services/sessions/get-session";
import { SessionActions } from "./session-actions";

export const metadata: Metadata = { title: "Session · MockTalk" };

export default function SessionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SessionContent params={params} />
    </Suspense>
  );
}

async function SessionContent({ params }: { params: Promise<{ id: string }> }) {
  const user = await getPageUser();
  const { id } = await params;
  const session = await getSession(user.id, id).catch((err) => {
    if (err instanceof ApiError && err.status === 404) notFound();
    throw err;
  });

  const hasReport = ["evaluating", "completed"].includes(session.status);

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">
          {MODE_LABEL[session.mode]} · {LANGUAGE_LABEL[session.language]} ·{" "}
          {minutes(session.durationSec)}
        </h1>
        <StatusBadge status={session.status} />
      </div>

      <Card className="space-y-2 text-sm">
        <p>
          <span className="text-foreground/60">Created:</span>{" "}
          {session.createdAt.toLocaleString("en-GB")}
        </p>
        <p>
          <span className="text-foreground/60">Questions prepared:</span>{" "}
          {session.questionCount ?? "not yet"}
        </p>
        <p>
          <span className="text-foreground/60">Recording:</span>{" "}
          {session.recordingConsent ? "will be saved" : "not saved"}
        </p>
        <div>
          <span className="text-foreground/60">Materials:</span>
          <ul className="ml-4 list-disc">
            {session.materials.map((m) => (
              <li key={m.id}>
                {m.deleted ? <em>material deleted</em> : m.title}
              </li>
            ))}
          </ul>
        </div>
      </Card>

      {session.status === "failed" ? (
        <Alert>
          {session.endedAt
            ? "The call finished but the report could not be created. You can try again."
            : (session.errorMessage ??
              "This session could not be prepared. Create a new one.")}
        </Alert>
      ) : null}
      {session.status === "ready" ? (
        <Alert tone="info">
          The live call screen is not available yet in this version, so the call
          cannot be started from here.
        </Alert>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        {hasReport ? (
          <ButtonLink href={`/sessions/${session.id}/report`}>
            View report
          </ButtonLink>
        ) : null}
        <SessionActions
          id={session.id}
          status={session.status}
          hasCall={session.endedAt !== null}
        />
      </div>

      <Link href="/history" className="inline-block text-sm underline">
        Back to history
      </Link>
    </div>
  );
}
