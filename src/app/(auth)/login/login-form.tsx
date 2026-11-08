"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useActionState } from "react";
import { loginAction, type FormState } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Alert } from "@/components/ui/feedback";

// The only part of the form that depends on the URL. It sits in its own Suspense boundary so the form
// itself is rendered once and never swapped: a form that is replaced after the page loads loses the
// error message when someone submits it quickly (found by the browser test).
function CallbackUrlField() {
  const callbackUrl = useSearchParams().get("callbackUrl") ?? "";
  return <input type="hidden" name="callbackUrl" value={callbackUrl} />;
}

export function LoginForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(
    loginAction,
    {},
  );

  return (
    <form action={action} className="space-y-4" noValidate>
      <Suspense fallback={<input type="hidden" name="callbackUrl" value="" />}>
        <CallbackUrlField />
      </Suspense>
      {state.error ? <Alert>{state.error}</Alert> : null}
      <Input
        id="email"
        label="Email"
        type="email"
        defaultValue={state.values?.email}
        autoComplete="email"
        required
      />
      <Input
        id="password"
        label="Password"
        type="password"
        autoComplete="current-password"
        required
      />
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Logging in…" : "Log in"}
      </Button>
      <p className="text-center text-sm text-foreground/70">
        No account?{" "}
        <Link href="/register" className="underline">
          Sign up
        </Link>
      </p>
    </form>
  );
}
