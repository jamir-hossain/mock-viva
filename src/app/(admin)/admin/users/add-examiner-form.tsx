'use client';

import { Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import {
   Field,
   FieldDescription,
   FieldError,
   FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
   Sheet,
   SheetContent,
   SheetDescription,
   SheetHeader,
   SheetTitle,
   SheetTrigger,
} from '@/components/ui/sheet';
import { apiFetch, ApiClientError } from '@/lib/api-client';

// The owner adds an examiner and chooses the first password to pass on. Examiners cannot sign up
// themselves: this is the only way their accounts are made. The form lives in a bottom sheet on
// phones and in a card on wider screens (the same fields, so only one is shown at a time).
export function AddExaminerForm() {
   const router = useRouter();
   const [open, setOpen] = useState(false);
   const [pending, setPending] = useState(false);
   const [error, setError] = useState<string>();
   const [fields, setFields] = useState<Record<string, string>>({});
   const [added, setAdded] = useState<string>();

   async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
      e.preventDefault();
      const form = e.currentTarget;
      const data = new FormData(form);
      setError(undefined);
      setFields({});
      setAdded(undefined);
      setPending(true);
      try {
         const created = await apiFetch<{ name: string; email: string }>(
            '/api/admin/users',
            {
               method: 'POST',
               headers: { 'Content-Type': 'application/json' },
               body: JSON.stringify({
                  name: data.get('name'),
                  email: data.get('email'),
                  password: data.get('password'),
               }),
            },
         );
         form.reset();
         setAdded(`${created.name} (${created.email})`);
         setOpen(false);
         router.refresh();
      } catch (err) {
         if (err instanceof ApiClientError) {
            setError(err.message);
            setFields(err.fields);
         } else setError('Could not add the examiner');
      } finally {
         setPending(false);
      }
   }

   const confirmation = added ? (
      <div role="status">
         <Alert tone="info">
            Added {added} as an examiner. Give them the password you chose; they
            can log in with their email.
         </Alert>
      </div>
   ) : null;

   const form = (idPrefix: string) => (
      <form onSubmit={onSubmit} noValidate className="space-y-4">
         {error && Object.keys(fields).length === 0 ? (
            <Alert>{error}</Alert>
         ) : null}
         <Field>
            <FieldLabel htmlFor={`${idPrefix}-name`}>Name</FieldLabel>
            <Input
               id={`${idPrefix}-name`}
               name="name"
               autoComplete="off"
               aria-invalid={Boolean(fields.name)}
            />
            <FieldError>{fields.name}</FieldError>
         </Field>
         <Field>
            <FieldLabel htmlFor={`${idPrefix}-email`}>Email</FieldLabel>
            <Input
               id={`${idPrefix}-email`}
               name="email"
               type="email"
               autoComplete="off"
               aria-invalid={Boolean(fields.email)}
            />
            <FieldError>{fields.email}</FieldError>
         </Field>
         <Field>
            <FieldLabel htmlFor={`${idPrefix}-password`}>
               First password
            </FieldLabel>
            <Input
               id={`${idPrefix}-password`}
               name="password"
               type="password"
               autoComplete="new-password"
               aria-invalid={Boolean(fields.password)}
            />
            <FieldDescription>
               At least 8 characters. Pass it on to the examiner yourself.
            </FieldDescription>
            <FieldError>{fields.password}</FieldError>
         </Field>
         <Button
            type="submit"
            disabled={pending}
            className="h-12 w-full text-base md:h-10 md:w-auto md:px-5 md:text-sm"
         >
            {pending ? 'Adding…' : 'Add examiner'}
         </Button>
      </form>
   );

   return (
      <div className="space-y-3">
         {confirmation}

         {/* Phones: a button that opens a bottom sheet. */}
         <div className="md:hidden">
            <Sheet
               open={open}
               onOpenChange={(next) => {
                  setOpen(next);
                  if (!next) {
                     setError(undefined);
                     setFields({});
                  }
               }}
            >
               <SheetTrigger
                  render={<Button className="h-12 w-full gap-2 text-base" />}
               >
                  <Plus className="size-5" />
                  Add examiner
               </SheetTrigger>
               <SheetContent
                  side="bottom"
                  className="max-h-[90dvh] overflow-y-auto rounded-t-2xl"
               >
                  <SheetHeader>
                     <SheetTitle className="text-lg">
                        Add an examiner
                     </SheetTitle>
                     <SheetDescription>
                        Examiners cannot sign up themselves.
                     </SheetDescription>
                  </SheetHeader>
                  <div className="px-4 pb-6">
                     {open ? form('sheet-examiner') : null}
                  </div>
               </SheetContent>
            </Sheet>
         </div>

         {/* Wider screens: a card above the table. */}
         <section
            aria-labelledby="add-examiner-heading"
            className="hidden rounded-2xl border bg-card p-6 md:block"
         >
            <h2 id="add-examiner-heading" className="text-base font-semibold">
               Add an examiner
            </h2>
            <p className="mb-4 text-sm text-muted-foreground">
               Examiners cannot sign up themselves. Choose their first password
               and pass it on.
            </p>
            <div className="max-w-md">{form('examiner')}</div>
         </section>
      </div>
   );
}
