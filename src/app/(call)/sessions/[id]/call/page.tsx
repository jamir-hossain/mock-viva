import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { PageSkeleton } from '@/components/ui/feedback';
import { ApiError } from '@/lib/errors';
import { getPageUser } from '@/lib/page-auth';
import { getSession } from '@/services/sessions/get-session';
import { CallScreen } from './call-screen';

export const metadata: Metadata = { title: 'Live call · MockTalk' };

type Params = Promise<{ id: string }>;

export default function CallPage({ params }: { params: Params }) {
   return (
      <Suspense
         fallback={
            <div className="p-4">
               <PageSkeleton />
            </div>
         }
      >
         <CallContent params={params} />
      </Suspense>
   );
}

async function CallContent({ params }: { params: Params }) {
   const user = await getPageUser();
   const { id } = await params;
   const session = await getSession(user.id, id).catch((err) => {
      if (err instanceof ApiError && err.status === 404) redirect('/history');

      throw err;
   });

   // Only a session that is ready can start a call; anything else goes back to its page.
   if (session.status !== 'ready') redirect(`/sessions/${id}`);

   return (
      <CallScreen
         sessionId={session.id}
         mode={session.mode}
         language={session.language}
         durationSec={session.durationSec}
         recordingConsent={session.recordingConsent}
      />
   );
}
