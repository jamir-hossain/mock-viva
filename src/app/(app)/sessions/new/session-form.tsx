'use client';

import { useRouter } from 'next/navigation';
import { Check, X } from 'lucide-react';
import { useState, useTransition } from 'react';
import { Combobox } from '@/components/combobox';
import { Button } from '@/components/ui/button';
import { Alert, Card } from '@/components/ui/feedback';
import { Checkbox } from '@/components/ui/checkbox';
import {
   Field,
   FieldContent,
   FieldDescription,
   FieldLabel,
   FieldTitle,
} from '@/components/ui/field';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/ui/select';
import { apiFetch, ApiClientError } from '@/lib/api-client';
import {
   DEFAULT_PERSONA,
   PERSONAS,
   PERSONA_KEYS,
   type PersonaKey,
} from '@/lib/personas';

const MAX_MATERIALS = 5; // same limit as the server
const DURATIONS = [300, 600, 1200] as const;
const MODE_OPTIONS = [
   { value: 'viva', label: 'Viva (questions from your notes)' },
   { value: 'interview', label: 'Interview (CV and job description)' },
];
const LANGUAGE_OPTIONS = [
   { value: 'en', label: 'English' },
   { value: 'bn', label: 'Bangla' },
];

type Props = {
   materials: { id: string; title: string; kind: string }[];
   minutesLeft: number;
   // From the account settings.
   defaultLanguage: 'en' | 'bn';
};

export function SessionForm({
   materials,
   minutesLeft,
   defaultLanguage,
}: Props) {
   const router = useRouter();
   // Nothing is chosen at first: the student picks the materials on purpose.
   const [selected, setSelected] = useState<string[]>([]);
   const [durationSec, setDurationSec] = useState<number>(300);
   const [persona, setPersona] = useState<PersonaKey>(DEFAULT_PERSONA);
   const [mode, setMode] = useState<'viva' | 'interview'>('viva');
   const [submitting, setSubmitting] = useState(false);
   // True until the next page has really opened, so the button never stays stuck after it succeeded.
   const [navigating, startNavigation] = useTransition();
   const pending = submitting || navigating;
   const [error, setError] = useState<string>();

   const fits = (d: number) => d / 60 <= minutesLeft;
   const noMinutes = !DURATIONS.some(fits);

   const add = (id: string) =>
      setSelected((cur) => (cur.includes(id) ? cur : [...cur, id]));
   const remove = (id: string) =>
      setSelected((cur) => cur.filter((x) => x !== id));

   // The picker only offers materials that are not chosen yet.
   const available = materials
      .filter((m) => !selected.includes(m.id))
      .map((m) => ({ label: m.title, value: m.id }));
   const chosen = selected.flatMap((id) => {
      const m = materials.find((x) => x.id === id);

      return m ? [m] : [];
   });
   const full = selected.length >= MAX_MATERIALS;

   async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
      e.preventDefault();
      setError(undefined);
      if (selected.length === 0)
         return setError('Choose at least one material');
      if (selected.length > MAX_MATERIALS)
         return setError(`Choose at most ${MAX_MATERIALS} materials`);

      const form = new FormData(e.currentTarget);
      setSubmitting(true);
      try {
         // The server writes the question plan with AI, which can take 10 to 30 seconds.
         const created = await apiFetch<{ id: string }>('/api/sessions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
               materialIds: selected,
               mode: form.get('mode'),
               language: form.get('language'),
               durationSec,
               persona: form.get('persona'),
               recordingConsent: form.get('recordingConsent') === 'on',
            }),
         });
         // replace, not push: Back from the new session must not return to a finished form.
         startNavigation(() => router.replace(`/sessions/${created.id}`));
      } catch (err) {
         setError(
            err instanceof ApiClientError
               ? err.message
               : 'Could not create the session',
         );
      } finally {
         setSubmitting(false);
      }
   }

   const submitLabel = submitting
      ? 'Preparing your questions…'
      : navigating
        ? 'Opening your session…'
        : 'Create session';

   return (
      <form
         onSubmit={onSubmit}
         className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]"
         noValidate
      >
         <div className="space-y-4">
            {error ? <Alert>{error}</Alert> : null}
            {noMinutes ? (
               <Alert>
                  You do not have enough practice minutes left this month for a
                  5-minute session.
               </Alert>
            ) : null}

            <Card className="space-y-3 p-5 md:p-6">
               <Step
                  n={1}
                  title="Material"
                  note={`${selected.length} of ${MAX_MATERIALS}`}
               />
               <Combobox
                  data={available}
                  placeholder={
                     full
                        ? `You can choose up to ${MAX_MATERIALS}`
                        : 'Search and add a material'
                  }
                  emptyText="No material found."
                  disabled={full || available.length === 0}
                  clearOnSelect
                  onSelect={(o) => add(o.value)}
               />
               {chosen.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                     No material chosen yet.
                  </p>
               ) : (
                  <ul className="space-y-2">
                     {chosen.map((m) => (
                        <li
                           key={m.id}
                           className="flex min-h-12 items-center gap-3 rounded-xl border border-primary bg-soft px-4 py-2 text-sm font-medium text-soft-foreground"
                        >
                           <Check className="size-4 shrink-0" />
                           <span className="min-w-0 flex-1 truncate">
                              {m.title}
                           </span>
                           <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Remove ${m.title}`}
                              onClick={() => remove(m.id)}
                           >
                              <X />
                           </Button>
                        </li>
                     ))}
                  </ul>
               )}
            </Card>

            <Card className="space-y-4 p-5 md:p-6">
               <Step n={2} title="Mode and language" />
               <div className="grid gap-4 sm:grid-cols-2">
                  <Field>
                     <FieldLabel htmlFor="mode">Mode</FieldLabel>
                     <Select
                        items={MODE_OPTIONS}
                        name="mode"
                        value={mode}
                        onValueChange={(v) =>
                           setMode(v as 'viva' | 'interview')
                        }
                     >
                        <SelectTrigger id="mode" className="w-full">
                           <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                           {MODE_OPTIONS.map((o) => (
                              <SelectItem key={o.value} value={o.value}>
                                 {o.label}
                              </SelectItem>
                           ))}
                        </SelectContent>
                     </Select>
                  </Field>
                  <Field>
                     <FieldLabel htmlFor="language">Language</FieldLabel>
                     <Select
                        items={LANGUAGE_OPTIONS}
                        name="language"
                        defaultValue={defaultLanguage}
                     >
                        <SelectTrigger id="language" className="w-full">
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
                  </Field>
               </div>
            </Card>

            <Card className="space-y-3 p-5 md:p-6">
               <Step
                  n={3}
                  title="Length"
                  note={`${minutesLeft} min left this month`}
               />
               <RadioGroup
                  name="duration"
                  value={String(durationSec)}
                  onValueChange={(v) => setDurationSec(Number(v))}
                  aria-label="Length"
                  className="grid grid-cols-3 gap-2"
               >
                  {DURATIONS.map((d) => (
                     <FieldLabel key={d} htmlFor={`duration-${d}`}>
                        <Field orientation="horizontal">
                           <FieldTitle>{d / 60} min</FieldTitle>
                           <RadioGroupItem
                              id={`duration-${d}`}
                              value={String(d)}
                              disabled={!fits(d)}
                              className="ml-auto"
                           />
                        </Field>
                     </FieldLabel>
                  ))}
               </RadioGroup>
            </Card>

            <Card className="space-y-3 p-5 md:p-6">
               <Step n={4} title="Examiner style" />
               <RadioGroup
                  name="persona"
                  value={persona}
                  onValueChange={(v) => setPersona(v as typeof persona)}
                  aria-label="Examiner style"
                  className="grid grid-cols-2 gap-2 md:grid-cols-4"
               >
                  {PERSONA_KEYS.map((key) => (
                     <FieldLabel key={key} htmlFor={`persona-${key}`}>
                        <Field orientation="horizontal">
                           <FieldTitle>{PERSONAS[key].label}</FieldTitle>
                           <RadioGroupItem
                              id={`persona-${key}`}
                              value={key}
                              className="ml-auto"
                           />
                        </Field>
                     </FieldLabel>
                  ))}
               </RadioGroup>
               <p className="text-xs text-muted-foreground">
                  {PERSONAS[persona].summary} The style changes how the examiner
                  speaks, not how you are scored.
               </p>
            </Card>

            <Card className="p-5 md:p-6">
               <Step n={5} title="Conversation recording" />
               <Field orientation="horizontal" className="mt-3">
                  <Checkbox id="recordingConsent" name="recordingConsent" />
                  <FieldContent>
                     <FieldLabel htmlFor="recordingConsent">
                        Record and save the conversation
                     </FieldLabel>
                     <FieldDescription>
                        Optional. Like recording a meeting, the whole
                        conversation is saved privately so you can replay it.
                        Only you can listen, and you can delete it any time.
                     </FieldDescription>
                  </FieldContent>
               </Field>
            </Card>

            <div className="lg:hidden">
               <Button
                  type="submit"
                  size="lg"
                  className="h-12 w-full text-base"
                  disabled={pending || noMinutes}
               >
                  {submitLabel}
               </Button>
            </div>
         </div>

         <Card className="hidden space-y-4 p-5 lg:sticky lg:top-6 lg:block">
            <p className="text-base font-semibold">Summary</p>
            <dl className="space-y-2 text-sm">
               <SummaryRow
                  label="Materials"
                  value={`${selected.length} selected`}
               />
               <SummaryRow
                  label="Mode"
                  value={mode === 'viva' ? 'Viva' : 'Interview'}
               />
               <SummaryRow label="Length" value={`${durationSec / 60} min`} />
               <SummaryRow label="Examiner" value={PERSONAS[persona].label} />
            </dl>
            <Button
               type="submit"
               size="lg"
               className="h-12 w-full text-base"
               disabled={pending || noMinutes}
            >
               {submitLabel}
            </Button>
         </Card>

         {pending ? (
            <p
               role="status"
               className="text-sm text-muted-foreground lg:col-span-2"
            >
               The examiner is reading your material. This can take up to half a
               minute.
            </p>
         ) : null}
      </form>
   );
}

function Step({ n, title, note }: { n: number; title: string; note?: string }) {
   return (
      <div className="flex items-center gap-3">
         <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-soft text-[13px] font-bold text-soft-foreground">
            {n}
         </span>
         <h2 className="text-base font-semibold">{title}</h2>
         {note ? (
            <span className="ml-auto text-xs text-muted-foreground">
               {note}
            </span>
         ) : null}
      </div>
   );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
   return (
      <div className="flex justify-between gap-3">
         <dt className="text-muted-foreground">{label}</dt>
         <dd className="font-medium">{value}</dd>
      </div>
   );
}
