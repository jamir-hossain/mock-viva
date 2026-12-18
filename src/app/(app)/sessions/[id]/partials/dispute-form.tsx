'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { apiFetch, ApiClientError } from '@/lib/api-client';

const MAX = 500;

// "Disagree with this score?" for one question. The comment goes to an administrator.
export function DisputeForm({
   reportId,
   questionId,
   alreadyFlagged,
}: {
   reportId: string;
   questionId: string;
   alreadyFlagged: boolean;
}) {
   const [open, setOpen] = useState(false);
   const [sent, setSent] = useState(alreadyFlagged);
   const [comment, setComment] = useState('');
   const [pending, setPending] = useState(false);
   const [error, setError] = useState<string>();

   async function onSubmit(e: React.FormEvent) {
      e.preventDefault();
      setError(undefined);
      setPending(true);
      try {
         await apiFetch(`/api/reports/${reportId}/disputes`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ questionId, comment }),
         });
         setSent(true);
         setOpen(false);
      } catch (err) {
         if (err instanceof ApiClientError && err.status === 409) {
            setSent(true); // flagged in another tab
            setOpen(false);

            return;
         }
         setError(
            err instanceof ApiClientError ? err.message : 'Could not send this',
         );
      } finally {
         setPending(false);
      }
   }

   if (sent) {
      return (
         <p role="status" className="text-xs text-muted-foreground">
            You flagged this score. An administrator will look at it.
         </p>
      );
   }
   if (!open) {
      return (
         <Button
            type="button"
            variant="link"
            size="sm"
            onClick={() => setOpen(true)}
            className="h-auto px-0 text-[13px] font-semibold text-muted-foreground hover:text-foreground"
         >
            Disagree with this score?
         </Button>
      );
   }

   return (
      <form onSubmit={onSubmit} className="space-y-2" noValidate>
         {error ? <Alert>{error}</Alert> : null}
         <Field>
            <FieldLabel htmlFor={`dispute-${questionId}`}>
               What looks wrong?
            </FieldLabel>
            <Textarea
               id={`dispute-${questionId}`}
               name={`dispute-${questionId}`}
               value={comment}
               onChange={(e) => setComment(e.target.value)}
               maxLength={MAX}
               rows={3}
            />
            <FieldDescription>{`${comment.length}/${MAX}. For example: the answer covered a point marked as missed.`}</FieldDescription>
         </Field>
         <div className="flex gap-2">
            <Button
               type="submit"
               className="h-10 px-4"
               disabled={pending || comment.trim().length === 0}
            >
               {pending ? 'Sending…' : 'Flag this score'}
            </Button>
            <Button
               type="button"
               variant="outline"
               className="h-10 px-4"
               onClick={() => setOpen(false)}
            >
               Cancel
            </Button>
         </div>
      </form>
   );
}
