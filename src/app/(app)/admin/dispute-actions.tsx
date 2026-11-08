"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { apiFetch, ApiClientError } from "@/lib/api-client";

export function DisputeActions({
  id,
  status,
}: {
  id: string;
  status: "open" | "reviewed";
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  async function setStatus(next: "open" | "reviewed") {
    setPending(true);
    setError(undefined);
    try {
      await apiFetch(`/api/admin/disputes/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not save");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button
        variant="secondary"
        className="px-3 py-1"
        disabled={pending}
        onClick={() => setStatus(status === "open" ? "reviewed" : "open")}
      >
        {status === "open" ? "Mark reviewed" : "Reopen"}
      </Button>
      {error ? <Alert>{error}</Alert> : null}
    </div>
  );
}
