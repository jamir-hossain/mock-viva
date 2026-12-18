import { Breadcrumbs } from '@/components/breadcrumbs';
import { DeleteModal } from '@/components/delete-modal';
import { PageHeader } from '@/components/page-header';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Alert, Card, PageSkeleton } from '@/components/ui/feedback';
import { LinkButton } from '@/components/ui/link-button';
import { ApiError } from '@/lib/errors';
import { formatDate } from '@/lib/format-date';
import { getPageUser } from '@/lib/page-auth';
import { LANGUAGE_LABEL, MODE_LABEL, minutes } from '@/lib/session-labels';
import { getSession } from '@/services/sessions/get-session';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { ReportView } from './partials/report-view';
import { SessionActions } from './partials/session-actions';

export const metadata: Metadata = { title: 'Session · MockTalk' };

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

   // The report is part of this page: it is polled while scoring and shown once it exists.
   const hasReport = ['evaluating', 'completed'].includes(session.status);
   const inProgress =
      session.status === 'live' || session.status === 'evaluating';

   const hint: Record<string, string> = {
      planning:
         'The examiner is reading your material and preparing questions.',
      ready: 'Your questions are ready. Start the call when you are.',
      live: 'A call is in progress.',
      evaluating: 'Your answers are being scored. This takes a moment.',
      cancelled: 'This session was cancelled.',
   };

   return (
      <div className="max-w-5xl">
         <Breadcrumbs
            breadcrumbs={[
               { title: 'History', href: '/history' },
               {
                  title: `${MODE_LABEL[session.mode]} · ${LANGUAGE_LABEL[session.language]} · ${minutes(session.durationSec)}`,
               },
            ]}
         />
         <PageHeader
            title={`${MODE_LABEL[session.mode]} · ${LANGUAGE_LABEL[session.language]} · ${minutes(session.durationSec)}`}
            description={hint[session.status]}
            actions={
               <>
                  {session.status !== 'completed' ? (
                     <StatusBadge status={session.status} />
                  ) : null}
                  {!inProgress ? (
                     <DeleteModal
                        routePath={`/api/sessions/${session.id}`}
                        redirectTo="/history"
                        message="This deletes the session, its report and its recorded conversation. It cannot be undone."
                        actionComponent={
                           <Button
                              variant="destructive"
                              size="lg"
                              className="h-11 px-4"
                           >
                              Delete
                           </Button>
                        }
                     />
                  ) : null}
               </>
            }
         />

         <div className="space-y-4">
            {session.status === 'failed' ? (
               <Alert>
                  {session.endedAt
                     ? 'The call finished but the report could not be created. You can try again.'
                     : (session.errorMessage ??
                       'This session could not be prepared. Create a new one.')}
               </Alert>
            ) : null}

            <Card className="p-5 md:p-6">
               <dl className="space-y-3 text-sm">
                  <Row label="Created">{formatDate(session.createdAt)}</Row>
                  <Row label="Questions prepared">
                     {session.questionCount ?? 'Not yet'}
                  </Row>
                  <Row label="Record and save the conversation">
                     {session.recordingConsent ? 'Yes' : 'No'}
                  </Row>
                  <div className="flex flex-col gap-1 sm:flex-row sm:justify-between sm:gap-3">
                     <dt className="text-muted-foreground">Materials</dt>
                     <dd>
                        <ul className="space-y-1 sm:text-right">
                           {session.materials.map((m) => (
                              <li key={m.id} className="font-medium">
                                 {m.deleted ? (
                                    <em>material deleted</em>
                                 ) : (
                                    m.title
                                 )}
                              </li>
                           ))}
                        </ul>
                     </dd>
                  </div>
               </dl>
            </Card>

            {session.status === 'ready' ||
            session.status === 'live' ||
            (session.status === 'failed' && session.endedAt !== null) ? (
               <div className="flex flex-wrap items-center gap-2">
                  {session.status === 'ready' ? (
                     <LinkButton
                        href={`/sessions/${session.id}/call`}
                        size="lg"
                        className="h-12 px-6 text-base"
                     >
                        Start call
                     </LinkButton>
                  ) : null}
                  <SessionActions
                     id={session.id}
                     status={session.status}
                     hasCall={session.endedAt !== null}
                  />
               </div>
            ) : null}

            {hasReport ? <ReportView id={session.id} /> : null}
         </div>
      </div>
   );
}

function Row({
   label,
   children,
}: {
   label: string;
   children: React.ReactNode;
}) {
   return (
      <div className="flex justify-between gap-3">
         <dt className="text-muted-foreground">{label}</dt>
         <dd className="font-medium">{children}</dd>
      </div>
   );
}
