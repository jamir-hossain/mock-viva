'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/ui/select';
import { apiFetch, ApiClientError } from '@/lib/api-client';

const LANGUAGE_OPTIONS = [
   { value: 'en', label: 'English' },
   { value: 'bn', label: 'Bangla' },
];

export function ProfileForm({
   name: savedName,
   preferredLanguage: savedLanguage,
}: {
   name: string;
   preferredLanguage: 'en' | 'bn';
}) {
   const router = useRouter();
   const [name, setName] = useState(savedName);
   const [language, setLanguage] = useState(savedLanguage);
   const [pending, setPending] = useState(false);
   const [error, setError] = useState<string>();
   const [fields, setFields] = useState<Record<string, string>>({});
   const [saved, setSaved] = useState(false);

   const changed = name !== savedName || language !== savedLanguage;

   async function onSubmit(e: React.FormEvent) {
      e.preventDefault();
      setError(undefined);
      setFields({});
      setSaved(false);
      setPending(true);
      try {
         // Only what changed is sent.
         const body: { name?: string; preferredLanguage?: string } = {};

         if (name !== savedName) body.name = name;
         if (language !== savedLanguage) body.preferredLanguage = language;
         await apiFetch('/api/me', {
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

   return (
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
         {error ? <Alert>{error}</Alert> : null}
         {saved ? <Alert tone="info">Saved.</Alert> : null}
         <Field>
            <FieldLabel htmlFor="name">Name</FieldLabel>
            <Input
               id="name"
               name="name"
               value={name}
               onChange={(e) => setName(e.target.value)}
               maxLength={60}
               autoComplete="name"
               aria-invalid={Boolean(fields.name)}
            />
            <FieldError>{fields.name}</FieldError>
         </Field>
         <Field>
            <FieldLabel htmlFor="preferredLanguage">
               Default call language
            </FieldLabel>
            <Select
               items={LANGUAGE_OPTIONS}
               name="preferredLanguage"
               value={language}
               onValueChange={(v) => setLanguage(v as 'en' | 'bn')}
            >
               <SelectTrigger
                  id="preferredLanguage"
                  className="w-full"
                  aria-invalid={Boolean(fields.preferredLanguage)}
               >
                  <SelectValue />
               </SelectTrigger>
               <SelectContent>
                  {LANGUAGE_OPTIONS.map((o) => (
                     <SelectItem key={o.value} value={o.value}>
                        {o.label}
                     </SelectItem>
                  ))}
               </SelectContent>
            </Select>
            <FieldError>{fields.preferredLanguage}</FieldError>
         </Field>
         <Button
            type="submit"
            size="lg"
            className="h-12 w-full text-base md:h-10 md:w-auto md:px-5 md:text-sm"
            disabled={pending || !changed}
         >
            {pending ? 'Saving…' : 'Save changes'}
         </Button>
      </form>
   );
}
