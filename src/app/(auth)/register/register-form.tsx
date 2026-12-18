'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { registerAction, type FormState } from '@/app/actions/auth';
import { Button } from '@/components/ui/button';
import {
   Field,
   FieldDescription,
   FieldError,
   FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Alert } from '@/components/ui/feedback';

export function RegisterForm() {
   const [state, action, pending] = useActionState<FormState, FormData>(
      registerAction,
      {},
   );
   const fields = state.fields ?? {};

   return (
      <form action={action} className="space-y-4" noValidate>
         {state.error ? <Alert>{state.error}</Alert> : null}
         <Field>
            <FieldLabel htmlFor="name">Name</FieldLabel>
            <Input
               id="name"
               name="name"
               defaultValue={state.values?.name}
               autoComplete="name"
               required
               aria-invalid={Boolean(fields.name)}
            />
            <FieldError>{fields.name}</FieldError>
         </Field>
         <Field>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input
               id="email"
               name="email"
               defaultValue={state.values?.email}
               type="email"
               autoComplete="email"
               required
               aria-invalid={Boolean(fields.email)}
            />
            <FieldError>{fields.email}</FieldError>
         </Field>
         <Field>
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <Input
               id="password"
               name="password"
               type="password"
               autoComplete="new-password"
               required
               aria-invalid={Boolean(fields.password)}
            />
            <FieldDescription>At least 8 characters</FieldDescription>
            <FieldError>{fields.password}</FieldError>
         </Field>
         <Button
            type="submit"
            disabled={pending}
            className="h-12 w-full text-base"
         >
            {pending ? 'Creating account…' : 'Create account'}
         </Button>
         <p className="text-center text-sm text-muted-foreground">
            Already have an account?{' '}
            <Link href="/login" className="font-semibold text-primary">
               Log in
            </Link>
         </p>
      </form>
   );
}
