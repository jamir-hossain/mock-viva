import { Suspense } from 'react';
import type { Metadata } from 'next';
import { PageHeader } from '@/components/page-header';
import { LinkButton } from '@/components/ui/link-button';
import { EmptyState, PageSkeleton } from '@/components/ui/feedback';
import { getPageUser } from '@/lib/page-auth';
import { listMaterials } from '@/services/materials/list-materials';
import { getMe } from '@/services/users/get-me';
import { SessionForm } from './session-form';

export const metadata: Metadata = { title: 'New session · MockTalk' };

export default function NewSessionPage() {
   return (
      <div className="max-w-5xl">
         <PageHeader
            title="New practice session"
            description="Pick your material, then the style and length of the call."
         />
         <Suspense fallback={<PageSkeleton />}>
            <NewSessionContent />
         </Suspense>
      </div>
   );
}

async function NewSessionContent() {
   const user = await getPageUser();
   const [{ items }, me] = await Promise.all([
      listMaterials(user.id, { limit: 50 }),
      getMe(user.id),
   ]);

   if (items.length === 0) {
      return (
         <EmptyState title="Add a study material first">
            <p className="mb-4">
               The examiner asks questions from your material.
            </p>
            <LinkButton href="/materials/new" className="h-12 px-6 text-base">
               Add material
            </LinkButton>
         </EmptyState>
      );
   }

   return (
      <SessionForm
         materials={items.map((m) => ({
            id: m.id,
            title: m.title,
            kind: m.kind,
         }))}
         minutesLeft={me.minutesLeft}
         defaultLanguage={me.preferredLanguage}
      />
   );
}
