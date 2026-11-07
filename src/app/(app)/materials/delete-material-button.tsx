"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { apiFetch, ApiClientError } from "@/lib/api-client";

export function DeleteMaterialButton({
  id,
  title,
  redirectTo,
}: {
  id: string;
  title: string;
  redirectTo?: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  async function onDelete() {
    if (
      !window.confirm(
        `Delete "${title}"? Past sessions keep working, but this material is removed.`,
      )
    )
      return;
    setPending(true);
    setError(undefined);
    try {
      await apiFetch(`/api/materials/${id}`, { method: "DELETE" });
      if (redirectTo) router.push(redirectTo);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Could not delete",
      );
      setPending(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button
        variant="danger"
        className="px-3 py-1"
        onClick={onDelete}
        disabled={pending}
      >
        {pending ? "Deleting…" : "Delete"}
      </Button>
      {error ? <Alert>{error}</Alert> : null}
    </div>
  );
}
