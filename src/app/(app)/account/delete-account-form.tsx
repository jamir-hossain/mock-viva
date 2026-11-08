"use client";

import { useState } from "react";
import { logoutAction } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Input } from "@/components/ui/field";
import { apiFetch, ApiClientError } from "@/lib/api-client";

// The word has to be typed, so the button is not pressed by accident.
const CONFIRM_WORD = "DELETE";

export function DeleteAccountForm() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [fields, setFields] = useState<Record<string, string>>({});

  const ready = password.length > 0 && confirm === CONFIRM_WORD;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setError(undefined);
    setFields({});
    setPending(true);
    try {
      await apiFetch("/api/me", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        setFields(err.fields);
      } else setError("Could not delete the account");
      setPending(false);
      return;
    }
    // Next.js keeps the page we leave in memory (hidden) for a while, so the typed password is
    // cleared first: it must not stay in the page after the account is gone.
    setPassword("");
    setConfirm("");
    // The account is gone; this ends the login in this browser too and goes to the login page.
    await logoutAction();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <p className="text-sm text-foreground/70">
        This permanently deletes your materials, sessions, reports, recordings
        and your account. It cannot be undone. A call or scoring that is still
        running has to finish first.
      </p>
      {/* A field error already says it, so the banner is only for other problems. */}
      {error && !fields.password ? <Alert>{error}</Alert> : null}
      <Input
        id="delete-password"
        name="password"
        type="password"
        label="Your password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={fields.password}
      />
      <Input
        id="delete-confirm"
        name="confirm"
        label={`Type ${CONFIRM_WORD} to confirm`}
        autoComplete="off"
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
      />
      <Button type="submit" variant="danger" disabled={pending || !ready}>
        {pending ? "Deleting…" : "Delete my account"}
      </Button>
    </form>
  );
}
