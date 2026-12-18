import { Suspense } from 'react';
import type { Metadata } from 'next';
import { PageHeader } from '@/components/page-header';
import { PageSkeleton } from '@/components/ui/feedback';
import { ProfileContent } from '../profile-content';

export const metadata: Metadata = { title: 'Profile · MockTalk' };

export default function ProfilePage() {
   return (
      <>
         <PageHeader
            title="Profile"
            description="Your name, call language and account."
         />
         <Suspense fallback={<PageSkeleton />}>
            <ProfileContent />
         </Suspense>
      </>
   );
}
