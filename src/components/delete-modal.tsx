'use client';

import { Button } from '@/components/ui/button';
import {
   Dialog,
   DialogContent,
   DialogDescription,
   DialogTitle,
   DialogTrigger,
} from '@/components/ui/dialog';
import { apiFetch } from '@/lib/api-client';
import { AlertTriangle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type ReactElement } from 'react';

type Props = {
   /** API route that handles DELETE (it checks auth and ownership itself). */
   routePath: string;
   /** What will be deleted and what happens to related data. */
   message?: string;
   /** The element that opens the dialog (a Button, an icon button...). Omit it when you control `open`. */
   actionComponent?: ReactElement;
   /** Controlled mode, used by ActionsDropdown (its menu closes, so the dialog must live outside it). */
   open?: boolean;
   onOpenChange?: (open: boolean) => void;
   /** Where to go after a successful delete (for example the list page). Default: refresh this page. */
   redirectTo?: string;
   onDeleted?: () => void;
};

/**
 * The one confirm-then-delete dialog. Every delete in the app uses it (never `window.confirm`).
 * It sends DELETE, then refreshes the page or goes to `redirectTo`; a failure is shown inside the dialog.
 */
export function DeleteModal({
   routePath,
   message,
   actionComponent,
   open: controlledOpen,
   onOpenChange,
   redirectTo,
   onDeleted,
}: Props) {
   const router = useRouter();
   const [innerOpen, setInnerOpen] = useState(false);
   const [busy, setBusy] = useState(false);
   const [error, setError] = useState<string | null>(null);

   const open = controlledOpen ?? innerOpen;
   const setOpen = (next: boolean) => {
      if (next) setError(null);
      onOpenChange?.(next);
      if (controlledOpen === undefined) setInnerOpen(next);
   };

   async function confirmDelete() {
      setBusy(true);
      setError(null);
      try {
         await apiFetch(routePath, { method: 'DELETE' });
         setOpen(false);
         onDeleted?.();
         if (redirectTo) router.push(redirectTo);
         else router.refresh();
      } catch (e) {
         setError(e instanceof Error ? e.message : 'Could not delete.');
      } finally {
         setBusy(false);
      }
   }

   return (
      <Dialog open={open} onOpenChange={setOpen}>
         {actionComponent ? <DialogTrigger render={actionComponent} /> : null}
         <DialogContent className="p-6 sm:max-w-[400px]">
            <div className="flex flex-col gap-4">
               <div className="flex items-center gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
                     <AlertTriangle className="size-5" />
                  </div>
                  <DialogTitle className="text-lg font-semibold">
                     Delete this item?
                  </DialogTitle>
               </div>
               <DialogDescription>
                  {message ?? 'This cannot be undone.'}
               </DialogDescription>
               {error ? (
                  <p role="alert" className="text-sm text-destructive">
                     {error}
                  </p>
               ) : null}
               <div className="mt-2 flex items-center justify-end gap-3">
                  <Button variant="outline" onClick={() => setOpen(false)}>
                     Cancel
                  </Button>
                  <Button
                     variant="destructive"
                     disabled={busy}
                     onClick={confirmDelete}
                  >
                     {busy ? 'Deleting…' : 'Delete'}
                  </Button>
               </div>
            </div>
         </DialogContent>
      </Dialog>
   );
}
