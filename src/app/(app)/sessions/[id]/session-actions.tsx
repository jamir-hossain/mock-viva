"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { apiFetch, ApiClientError } from "@/lib/api-client";

type Props = { id: string; status: string; hasCall: boolean };

export function SessionActions({ id, status, hasCall }: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  async function run(action: () => Promise<void>) {
    setPending(true);
    setError(undefined);
    try {
      await action();
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Something went wrong",
      );
      setPending(false);
    }
  }

  const cancel = () =>
    run(async () => {
      await apiFetch(`/api/sessions/${id}/cancel`, { method: "POST" });
      router.refresh();
      setPending(false);
    });

  const retry = () =>
    run(async () => {
      await apiFetch(`/api/sessions/${id}/evaluate`, { method: "POST" });
      router.push(`/sessions/${id}/report`);
    });

  const endCall = () =>
    run(async () => {
      await apiFetch(`/api/sessions/${id}/end`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "student_ended" }),
      });
      router.refresh();
      setPending(false);
    });

  const remove = () => {
    if (!window.confirm("Delete this session, its report and its recording?"))
      return;
    return run(async () => {
      await apiFetch(`/api/sessions/${id}`, { method: "DELETE" });
      router.push("/history");
    });
  };

  const inProgress = status === "live" || status === "evaluating";

  return (
    <>
      {status === "ready" ? (
        <Button variant="secondary" onClick={cancel} disabled={pending}>
          Cancel session
        </Button>
      ) : null}
      {status === "failed" && hasCall ? (
        <Button onClick={retry} disabled={pending}>
          Retry report
        </Button>
      ) : null}
      {status === "live" ? (
        <Button variant="secondary" onClick={endCall} disabled={pending}>
          End call
        </Button>
      ) : null}
      {!inProgress ? (
        <Button variant="danger" onClick={remove} disabled={pending}>
          Delete
        </Button>
      ) : null}
      {error ? (
        <div className="basis-full">
          <Alert>{error}</Alert>
        </div>
      ) : null}
    </>
  );
}
