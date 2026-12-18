'use client';

import { Button } from '@/components/ui/button';
import { Alert, Card } from '@/components/ui/feedback';
import {
   Field,
   FieldDescription,
   FieldError,
   FieldLabel,
   FieldTitle,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/ui/select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { ApiClientError, apiFetch } from '@/lib/api-client';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

const MAX_MB = 4; // keep in step with MAX_UPLOAD_MB on the server

const KIND_OPTIONS = [
   { value: 'notes', label: 'Notes' },
   { value: 'cv', label: 'CV' },
   { value: 'job_description', label: 'Job description' },
   { value: 'other', label: 'Other' },
];

export function MaterialForm() {
   const router = useRouter();
   const [source, setSource] = useState<'file' | 'text'>('file');
   const [submitting, setSubmitting] = useState(false);
   // True until the next page has really opened, so the button never stays stuck after it succeeded.
   const [navigating, startNavigation] = useTransition();
   const pending = submitting || navigating;
   const [error, setError] = useState<string>();
   const [fields, setFields] = useState<Record<string, string>>({});

   async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
      e.preventDefault();
      setError(undefined);
      setFields({});

      const form = new FormData(e.currentTarget);

      // Only send the part that is chosen, so the server never sees both a file and text.
      if (source === 'file') form.delete('text');
      else form.delete('file');

      const file = form.get('file');

      if (source === 'file' && !(file instanceof File && file.size > 0)) {
         setFields({ file: 'Choose a PDF or DOCX file' });

         return;
      }
      if (file instanceof File && file.size > MAX_MB * 1024 * 1024) {
         setFields({ file: `File is larger than ${MAX_MB} MB` });

         return;
      }

      setSubmitting(true);
      try {
         const created = await apiFetch<{ id: string }>('/api/materials', {
            method: 'POST',
            body: form,
         });
         // replace, not push: Back from the new material must not return to a finished "Add" form.
         startNavigation(() => router.replace(`/materials/${created.id}`));
      } catch (err) {
         if (err instanceof ApiClientError) {
            setError(err.message);
            setFields(err.fields);
         } else setError('Could not upload');
      } finally {
         setSubmitting(false);
      }
   }

   return (
      <form onSubmit={onSubmit} noValidate>
         <Card className="space-y-5 p-5 md:p-6">
            {error ? <Alert>{error}</Alert> : null}

            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
               <Field>
                  <FieldLabel htmlFor="title">Title</FieldLabel>
                  <Input
                     id="title"
                     name="title"
                     maxLength={120}
                     required={source === 'text'}
                     aria-invalid={Boolean(fields.title)}
                  />
                  {source === 'file' ? (
                     <FieldDescription>
                        Optional: the file name is used if you leave it empty
                     </FieldDescription>
                  ) : null}
                  <FieldError>{fields.title}</FieldError>
               </Field>
               <Field>
                  <FieldLabel htmlFor="kind">Type</FieldLabel>
                  <Select items={KIND_OPTIONS} name="kind" defaultValue="notes">
                     <SelectTrigger id="kind" className="w-full">
                        <SelectValue />
                     </SelectTrigger>
                     <SelectContent>
                        {KIND_OPTIONS.map((o) => (
                           <SelectItem key={o.value} value={o.value}>
                              {o.label}
                           </SelectItem>
                        ))}
                     </SelectContent>
                  </Select>
               </Field>
            </div>

            <fieldset className="space-y-3">
               <legend className="mb-1 text-sm font-medium">Content</legend>
               <RadioGroup
                  name="source"
                  value={source}
                  onValueChange={(v) => setSource(v as 'file' | 'text')}
                  aria-label="Content"
                  className="grid grid-cols-2 gap-2"
               >
                  {(['file', 'text'] as const).map((value) => (
                     <FieldLabel key={value} htmlFor={`source-${value}`}>
                        <Field orientation="horizontal">
                           <FieldTitle>
                              {value === 'file'
                                 ? 'Upload a file'
                                 : 'Paste text'}
                           </FieldTitle>
                           <RadioGroupItem
                              id={`source-${value}`}
                              value={value}
                              className="ml-auto"
                           />
                        </Field>
                     </FieldLabel>
                  ))}
               </RadioGroup>
               {source === 'file' ? (
                  <Field>
                     <FieldLabel htmlFor="file">PDF or DOCX file</FieldLabel>
                     <Input
                        id="file"
                        name="file"
                        type="file"
                        accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                        aria-invalid={Boolean(fields.file)}
                     />
                     <FieldDescription>{`Up to ${MAX_MB} MB. Scanned PDFs without text cannot be read: paste the text instead.`}</FieldDescription>
                     <FieldError>{fields.file}</FieldError>
                  </Field>
               ) : (
                  <Field>
                     <FieldLabel htmlFor="text">Text</FieldLabel>
                     <Textarea
                        id="text"
                        name="text"
                        rows={12}
                        aria-invalid={Boolean(fields.text)}
                     />
                     <FieldError>{fields.text}</FieldError>
                  </Field>
               )}
            </fieldset>

            <div className="flex flex-col-reverse gap-2 sm:flex-row">
               <Button
                  type="submit"
                  size="lg"
                  className="h-12 px-6 text-base"
                  disabled={pending}
               >
                  {pending ? 'Adding…' : 'Add material'}
               </Button>
               <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  className="h-12 px-6 text-base"
                  onClick={() => router.push('/materials')}
                  disabled={pending}
               >
                  Cancel
               </Button>
            </div>
         </Card>
      </form>
   );
}
