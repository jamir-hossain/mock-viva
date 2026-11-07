"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Input, Textarea } from "@/components/ui/field";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { DeleteMaterialButton } from "../delete-material-button";

type Material = {
  id: string;
  title: string;
  kind: string;
  charCount: number;
  text: string;
  sections: { heading: string }[];
};

export function MaterialEditor({ material }: { material: Material }) {
  const router = useRouter();
  const [title, setTitle] = useState(material.title);
  const [text, setText] = useState(material.text);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [fields, setFields] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);

  const changed = title !== material.title || text !== material.text;

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    setFields({});
    setSaved(false);
    setPending(true);
    try {
      // Only what changed is sent, so a rename does not recalculate the sections.
      const body: { title?: string; text?: string } = {};
      if (title !== material.title) body.title = title;
      if (text !== material.text) body.text = text;
      await apiFetch(`/api/materials/${material.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      setSaved(true);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        setFields(err.fields);
      } else setError("Could not save");
    } finally {
      setPending(false);
    }
  }

  const headings = material.sections.map((s) => s.heading).filter(Boolean);

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{material.title}</h1>
        <Link href="/materials" className="text-sm underline">
          Back to materials
        </Link>
      </div>

      <p className="text-sm text-foreground/60">
        {material.charCount.toLocaleString("en-GB")} characters ·{" "}
        {material.sections.length} section
        {material.sections.length === 1 ? "" : "s"}
        {headings.length > 0
          ? ` · ${headings.slice(0, 6).join(", ")}${headings.length > 6 ? "…" : ""}`
          : ""}
      </p>

      <form onSubmit={onSave} className="space-y-4" noValidate>
        {error ? <Alert>{error}</Alert> : null}
        {saved ? <Alert tone="info">Saved.</Alert> : null}
        <Input
          id="title"
          label="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
          error={fields.title}
        />
        <Textarea
          id="text"
          label="Extracted text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={18}
          error={fields.text}
          hint="Fix any extraction mistakes here. The examiner uses this text."
        />
        <div className="flex gap-3">
          <Button type="submit" disabled={pending || !changed}>
            {pending ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </form>

      <div className="border-t border-foreground/10 pt-4">
        <DeleteMaterialButton
          id={material.id}
          title={material.title}
          redirectTo="/materials"
        />
      </div>
    </div>
  );
}
