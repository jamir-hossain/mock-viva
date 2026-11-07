import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, PageSkeleton } from "@/components/ui/feedback";
import { getPageUser } from "@/lib/page-auth";
import { listMaterials } from "@/services/materials/list-materials";
import { DeleteMaterialButton } from "./delete-material-button";

export const metadata: Metadata = { title: "Materials · MockTalk" };

const KIND_LABELS: Record<string, string> = {
  notes: "Notes",
  cv: "CV",
  job_description: "Job description",
  other: "Other",
};

export default function MaterialsPage() {
  return (
    <>
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Study materials</h1>
        <ButtonLink href="/materials/new">Add material</ButtonLink>
      </div>
      <Suspense fallback={<PageSkeleton />}>
        <MaterialList />
      </Suspense>
    </>
  );
}

async function MaterialList() {
  const user = await getPageUser();
  const { items } = await listMaterials(user.id, { limit: 50 });

  if (items.length === 0) {
    return (
      <EmptyState title="No materials yet">
        Upload a PDF or DOCX, or paste text. The examiner asks questions from
        what you add.
      </EmptyState>
    );
  }

  return (
    <ul className="divide-y divide-foreground/10 rounded-lg border border-foreground/15">
      {items.map((m) => (
        <li
          key={m.id}
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
        >
          <div className="min-w-0">
            <Link
              href={`/materials/${m.id}`}
              className="font-medium underline-offset-4 hover:underline"
            >
              {m.title}
            </Link>
            <p className="text-xs text-foreground/60">
              {KIND_LABELS[m.kind] ?? m.kind} ·{" "}
              {m.charCount.toLocaleString("en-GB")} characters ·{" "}
              {m.createdAt.toLocaleDateString("en-GB")}
            </p>
          </div>
          <DeleteMaterialButton id={m.id} title={m.title} />
        </li>
      ))}
    </ul>
  );
}
