import { Suspense } from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { FileText, Plus, Upload } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { Card, EmptyState, PageSkeleton } from '@/components/ui/feedback';
import { LinkButton } from '@/components/ui/link-button';
import { formatDate } from '@/lib/format-date';
import { getPageUser } from '@/lib/page-auth';
import { listMaterials } from '@/services/materials/list-materials';
import { DeleteModal } from '@/components/delete-modal';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'Materials · MockTalk' };

const KIND_LABELS: Record<string, string> = {
   notes: 'Notes',
   cv: 'CV',
   job_description: 'Job description',
   other: 'Other',
};

export default function MaterialsPage() {
   return (
      <>
         <PageHeader
            title="Study materials"
            description="The examiner asks questions from what you add here."
            actions={
               <LinkButton href="/materials/new" className="h-11 gap-1.5 px-4">
                  <Plus className="size-4" />
                  Add material
               </LinkButton>
            }
         />
         <div className="space-y-4">
            <Link
               href="/materials/new"
               className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed bg-card px-4 py-8 text-center transition-colors hover:bg-muted"
            >
               <span className="flex size-11 items-center justify-center rounded-full bg-soft text-soft-foreground">
                  <Upload className="size-5" />
               </span>
               <span className="text-base font-semibold">
                  Upload a PDF or DOCX, or paste text
               </span>
               <span className="text-[13px] text-muted-foreground">
                  Up to 4 MB per file
               </span>
            </Link>
            <Suspense fallback={<PageSkeleton />}>
               <MaterialList />
            </Suspense>
         </div>
      </>
   );
}

async function MaterialList() {
   const user = await getPageUser();
   const { items } = await listMaterials(user.id, { limit: 50 });

   if (items.length === 0) {
      return (
         <EmptyState title="No materials yet">
            Upload a PDF or DOCX, or paste text. The examiner asks questions
            from what you add.
         </EmptyState>
      );
   }

   return (
      <Card className="p-0">
         <ul className="divide-y">
            {items.map((m) => (
               <li
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 md:px-5"
               >
                  <Link
                     href={`/materials/${m.id}`}
                     className="flex min-h-12 min-w-0 flex-1 items-center gap-3"
                  >
                     <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-soft text-soft-foreground">
                        <FileText className="size-5" />
                     </span>
                     <span className="min-w-0">
                        <span className="block truncate text-[15px] font-semibold">
                           {m.title}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                           {KIND_LABELS[m.kind] ?? m.kind} ·{' '}
                           {m.charCount.toLocaleString('en-GB')} characters ·{' '}
                           {formatDate(m.createdAt, 'date')}
                        </span>
                     </span>
                  </Link>
                  <DeleteModal
                     routePath={`/api/materials/${m.id}`}
                     message={`Delete "${m.title}"? Past sessions keep working, but this material is removed.`}
                     actionComponent={
                        <Button
                           variant="outline"
                           className="h-10 px-4 text-destructive"
                        >
                           Delete
                        </Button>
                     }
                  />
               </li>
            ))}
         </ul>
      </Card>
   );
}
