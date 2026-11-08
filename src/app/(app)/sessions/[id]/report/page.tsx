import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { ReportView } from "./report-view";

export const metadata: Metadata = { title: "Report · MockTalk" };

type Params = Promise<{ id: string }>;

export default function ReportPage({ params }: { params: Params }) {
  return (
    <div className="max-w-3xl space-y-6">
      {/* The id is a runtime value, so it is read behind a Suspense boundary. */}
      <Suspense fallback={<p role="status">Loading report…</p>}>
        <Report params={params} />
      </Suspense>
      <Link
        href="/history"
        className="inline-block text-sm underline print:hidden"
      >
        Back to history
      </Link>
    </div>
  );
}

async function Report({ params }: { params: Params }) {
  const { id } = await params;
  return <ReportView id={id} />;
}
