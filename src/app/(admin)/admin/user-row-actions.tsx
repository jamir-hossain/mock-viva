"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { ROLES, type Role } from "@/lib/constants";

const ROLE_LABEL: Record<Role, string> = {
  student: "Student",
  examiner: "Examiner",
  owner: "Owner",
};

type Props = {
  id: string;
  name: string;
  allowance: number;
  isDisabled: boolean;
  role: Role;
  // Your own row: the server refuses to disable yourself or drop your own admin role, so the
  // buttons are not offered.
  isSelf: boolean;
};

export function UserRowActions({
  id,
  name,
  allowance,
  isDisabled,
  role,
  isSelf,
}: Props) {
  const router = useRouter();
  const [minutes, setMinutes] = useState(String(allowance));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  async function update(body: Record<string, unknown>) {
    setPending(true);
    setError(undefined);
    try {
      await apiFetch(`/api/admin/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      router.refresh();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not save the change",
      );
    } finally {
      setPending(false);
    }
  }

  const parsed = Number(minutes);
  const valid =
    minutes.trim() !== "" && Number.isInteger(parsed) && parsed >= 0;
  const changed = valid && parsed !== allowance;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor={`allowance-${id}`}>
          Monthly minutes for {name}
        </label>
        <input
          id={`allowance-${id}`}
          type="number"
          min={0}
          max={100000}
          inputMode="numeric"
          value={minutes}
          onChange={(e) => setMinutes(e.target.value)}
          aria-invalid={!valid}
          className="w-20 rounded-md border border-foreground/20 bg-background px-2 py-1 text-sm aria-[invalid=true]:border-red-600"
        />
        <Button
          variant="secondary"
          className="px-3 py-1"
          disabled={pending || !changed}
          onClick={() => update({ monthlyMinuteAllowance: parsed })}
        >
          Save
        </Button>
        {isSelf ? null : (
          <>
            <Button
              variant={isDisabled ? "secondary" : "danger"}
              className="px-3 py-1"
              disabled={pending}
              onClick={() => {
                if (
                  !isDisabled &&
                  !window.confirm(
                    `Disable ${name}? They will be logged out of every new request.`,
                  )
                )
                  return;
                void update({ isDisabled: !isDisabled });
              }}
            >
              {isDisabled ? "Enable" : "Disable"}
            </Button>
            <label className="sr-only" htmlFor={`role-${id}`}>
              Role of {name}
            </label>
            <select
              id={`role-${id}`}
              value={role}
              disabled={pending}
              onChange={(e) => {
                const next = e.target.value as Role;
                if (next === role) return;
                if (
                  !window.confirm(
                    `Change the role of ${name} from ${ROLE_LABEL[role]} to ${ROLE_LABEL[next]}?`,
                  )
                ) {
                  // Put the selector back: the page still shows the old role.
                  e.target.value = role;
                  return;
                }
                void update({ role: next });
              }}
              className="rounded-md border border-foreground/20 bg-background px-2 py-1 text-sm"
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </select>
          </>
        )}
      </div>
      {!valid ? (
        <p role="alert" className="text-xs text-red-700 dark:text-red-400">
          Enter a whole number of minutes, 0 or more.
        </p>
      ) : null}
      {error ? <Alert>{error}</Alert> : null}
    </div>
  );
}
