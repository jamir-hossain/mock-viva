"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Input, Select, Textarea } from "@/components/ui/field";
import { apiFetch, ApiClientError } from "@/lib/api-client";

const MAX_MB = 4; // keep in step with MAX_UPLOAD_MB on the server

export function MaterialForm() {
  const router = useRouter();
  const [source, setSource] = useState<"file" | "text">("file");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [fields, setFields] = useState<Record<string, string>>({});

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(undefined);
    setFields({});

    const form = new FormData(e.currentTarget);
    // Only send the part that is chosen, so the server never sees both a file and text.
    if (source === "file") form.delete("text");
    else form.delete("file");

    const file = form.get("file");
    if (source === "file" && !(file instanceof File && file.size > 0)) {
      setFields({ file: "Choose a PDF or DOCX file" });
      return;
    }
    if (file instanceof File && file.size > MAX_MB * 1024 * 1024) {
      setFields({ file: `File is larger than ${MAX_MB} MB` });
      return;
    }

    setPending(true);
    try {
      const created = await apiFetch<{ id: string }>("/api/materials", {
        method: "POST",
        body: form,
      });
      router.push(`/materials/${created.id}`);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        setFields(err.fields);
      } else setError("Could not upload");
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      {error ? <Alert>{error}</Alert> : null}

      <Input
        id="title"
        label="Title"
        maxLength={120}
        error={fields.title}
        hint={
          source === "file"
            ? "Optional: the file name is used if you leave it empty"
            : undefined
        }
        required={source === "text"}
      />
      <Select id="kind" label="Type" defaultValue="notes">
        <option value="notes">Notes</option>
        <option value="cv">CV</option>
        <option value="job_description">Job description</option>
        <option value="other">Other</option>
      </Select>

      <fieldset className="space-y-3">
        <legend className="mb-1 text-sm font-medium">Content</legend>
        <div className="flex gap-4 text-sm">
          {(["file", "text"] as const).map((value) => (
            <label key={value} className="flex items-center gap-2">
              <input
                type="radio"
                name="source"
                checked={source === value}
                onChange={() => setSource(value)}
              />
              {value === "file" ? "Upload a file" : "Paste text"}
            </label>
          ))}
        </div>
        {source === "file" ? (
          <Input
            id="file"
            label="PDF or DOCX file"
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            hint={`Up to ${MAX_MB} MB. Scanned PDFs without text cannot be read: paste the text instead.`}
            error={fields.file}
          />
        ) : (
          <Textarea id="text" label="Text" error={fields.text} rows={12} />
        )}
      </fieldset>

      <div className="flex gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Adding…" : "Add material"}
        </Button>
        <Button
          type="button"
          variant="secondary"
          onClick={() => router.push("/materials")}
          disabled={pending}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
