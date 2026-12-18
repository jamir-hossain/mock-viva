import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { PageSkeleton } from '@/components/ui/feedback';
import { ApiError } from '@/lib/errors';
import { getPageUser } from '@/lib/page-auth';
import { getMaterial } from '@/services/materials/get-material';
import { MaterialEditor } from './material-editor';

export const metadata: Metadata = { title: 'Material · MockTalk' };

export default function MaterialPage({
   params,
}: {
   params: Promise<{ id: string }>;
}) {
   return (
      <Suspense fallback={<PageSkeleton />}>
         <MaterialContent params={params} />
      </Suspense>
   );
}

async function MaterialContent({
   params,
}: {
   params: Promise<{ id: string }>;
}) {
   const user = await getPageUser();
   const { id } = await params;

   const material = await getMaterial(user.id, id).catch((err) => {
      // Someone else's material, or a bad id, looks the same: not found.
      if (err instanceof ApiError && err.status === 404) notFound();

      throw err;
   });

   // Only the headings go to the client component; the section texts would just double the payload.
   return (
      <MaterialEditor
         material={{
            ...material,
            sections: material.sections.map((s) => ({ heading: s.heading })),
         }}
      />
   );
}
