'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { apiFetch, ApiClientError } from '@/lib/api-client';

// "Keep score" closes the dispute without changing anything (status reviewed); "Reopen" undoes it.
export function DisputeActions({
   id,
   status,
}: {
   id: string;
   status: 'open' | 'reviewed';
}) {
   const router = useRouter();
   const [pending, setPending] = useState(false);
   const [error, setError] = useState<string>();

   async function setStatus(next: 'open' | 'reviewed') {
      setPending(true);
      setError(undefined);
      try {
         await apiFetch(`/api/admin/disputes/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: next }),
         });
         router.refresh();
      } catch (err) {
         setError(
            err instanceof ApiClientError ? err.message : 'Could not save',
         );
      } finally {
         setPending(false);
      }
   }

   return (
      <div className="space-y-2">
         <Button
            variant={status === 'open' ? 'default' : 'outline'}
            className="h-11 w-full md:h-9 md:w-auto"
            disabled={pending}
            onClick={() => setStatus(status === 'open' ? 'reviewed' : 'open')}
         >
            {status === 'open' ? 'Mark resolved' : 'Reopen'}
         </Button>
         {error ? <Alert>{error}</Alert> : null}
      </div>
   );
}
