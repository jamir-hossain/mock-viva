'use client';

import { Breadcrumbs } from '@/components/breadcrumbs';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Alert, Card } from '@/components/ui/feedback';
import {
   Field,
   FieldDescription,
   FieldError,
   FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ApiClientError, apiFetch } from '@/lib/api-client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { DeleteModal } from '@/components/delete-modal';

type Material = {
   id: string;
   title: string;
   kind: string;
   charCount: number;
   text: string;
   sections: { heading: string }[];
};

export function MaterialEditor({ material }: { material: Material }) {
   const router = useRouter();
   const [title, setTitle] = useState(material.title);
   const [text, setText] = useState(material.text);
   const [pending, setPending] = useState(false);
   const [error, setError] = useState<string>();
   const [fields, setFields] = useState<Record<string, string>>({});
   const [saved, setSaved] = useState(false);

   const changed = title !== material.title || text !== material.text;

   async function onSave(e: React.FormEvent) {
      e.preventDefault();
      setError(undefined);
      setFields({});
      setSaved(false);
      setPending(true);
      try {
         // Only what changed is sent, so a rename does not recalculate the sections.
         const body: { title?: string; text?: string } = {};

         if (title !== material.title) body.title = title;
         if (text !== material.text) body.text = text;
         await apiFetch(`/api/materials/${material.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
         });
         setSaved(true);
         router.refresh();
      } catch (err) {
         if (err instanceof ApiClientError) {
            setError(err.message);
            setFields(err.fields);
         } else setError('Could not save');
      } finally {
         setPending(false);
      }
   }

   const headings = material.sections.map((s) => s.heading).filter(Boolean);

   return (
      <div>
         <Breadcrumbs
            breadcrumbs={[
               { title: 'Materials', href: '/materials' },
               { title: material.title },
            ]}
         />
         <PageHeader
            title={material.title}
            description={
               <>
                  {material.charCount.toLocaleString('en-GB')} characters ·{' '}
                  {material.sections.length} section
                  {material.sections.length === 1 ? '' : 's'}
                  {headings.length > 0
                     ? ` · ${headings.slice(0, 6).join(', ')}${headings.length > 6 ? '…' : ''}`
                     : ''}
               </>
            }
            actions={
               <DeleteModal
                  routePath={`/api/materials/${material.id}`}
                  redirectTo="/materials"
                  message={`Delete "${material.title}"? Past sessions keep working, but this material is removed.`}
                  actionComponent={
                     <Button variant="destructive" className="h-11 px-4">
                        Delete
                     </Button>
                  }
               />
            }
         />

         <form onSubmit={onSave} noValidate>
            <Card className="space-y-4 p-5 md:p-6">
               {error ? <Alert>{error}</Alert> : null}
               {saved ? <Alert tone="info">Saved.</Alert> : null}
               <Field>
                  <FieldLabel htmlFor="title">Title</FieldLabel>
                  <Input
                     id="title"
                     name="title"
                     value={title}
                     onChange={(e) => setTitle(e.target.value)}
                     maxLength={120}
                     aria-invalid={Boolean(fields.title)}
                  />
                  <FieldError>{fields.title}</FieldError>
               </Field>
               <Field>
                  <FieldLabel htmlFor="text">Extracted text</FieldLabel>
                  <Textarea
                     id="text"
                     name="text"
                     value={text}
                     onChange={(e) => setText(e.target.value)}
                     rows={18}
                     aria-invalid={Boolean(fields.text)}
                  />
                  <FieldDescription>
                     Fix any extraction mistakes here. The examiner uses this
                     text.
                  </FieldDescription>
                  <FieldError>{fields.text}</FieldError>
               </Field>
               <Button
                  type="submit"
                  size="lg"
                  className="h-12 w-full px-6 text-base sm:w-auto"
                  disabled={pending || !changed}
               >
                  {pending ? 'Saving…' : 'Save changes'}
               </Button>
            </Card>
         </form>
      </div>
   );
}
