"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Input } from "@/components/ui/field";
import { apiFetch, ApiClientError } from "@/lib/api-client";

// The owner adds an examiner and chooses the first password to pass on. Examiners cannot sign up
// themselves: this is the only way their accounts are made.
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
        "/api/admin/users",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: data.get("name"),
            email: data.get("email"),
            password: data.get("password"),
          }),
        },
      );
      form.reset();
      setAdded(`${created.name} (${created.email})`);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        setFields(err.fields);
      } else setError("Could not add the examiner");
    } finally {
      setPending(false);
    }
  }

  // Shown whether the form is open or closed, so adding several examiners in a row still gives feedback.
  const confirmation = added ? (
    <div role="status">
      <Alert tone="info">
        Added {added} as an examiner. Give them the password you chose; they can
        log in with their email.
      </Alert>
    </div>
  ) : null;

  if (!open) {
    return (
      <div className="space-y-2">
        {confirmation}
        <Button variant="secondary" onClick={() => setOpen(true)}>
          Add an examiner
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {confirmation}
      <form
        onSubmit={onSubmit}
        noValidate
        className="max-w-md space-y-3 rounded-lg border border-foreground/15 p-4"
      >
        <h3 className="font-medium">Add an examiner</h3>
        {error && Object.keys(fields).length === 0 ? (
          <Alert>{error}</Alert>
        ) : null}
        <Input
          id="examiner-name"
          name="name"
          label="Name"
          autoComplete="off"
          error={fields.name}
        />
        <Input
          id="examiner-email"
          name="email"
          type="email"
          label="Email"
          autoComplete="off"
          error={fields.email}
        />
        <Input
          id="examiner-password"
          name="password"
          type="password"
          label="First password"
          autoComplete="new-password"
          hint="At least 8 characters. Pass it on to the examiner yourself."
          error={fields.password}
        />
        <div className="flex gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? "Adding…" : "Add examiner"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setOpen(false);
              setError(undefined);
              setFields({});
            }}
          >
            Close
          </Button>
        </div>
      </form>
    </div>
  );
}
