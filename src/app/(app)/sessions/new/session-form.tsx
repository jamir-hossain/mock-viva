"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Select } from "@/components/ui/field";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import {
  DEFAULT_PERSONA,
  PERSONAS,
  PERSONA_KEYS,
  type PersonaKey,
} from "@/lib/personas";

const MAX_MATERIALS = 5; // same limit as the server
const DURATIONS = [300, 600, 1200] as const;

type Props = {
  materials: { id: string; title: string; kind: string }[];
  minutesLeft: number;
  // From the account settings.
  defaultLanguage: "en" | "bn";
};

export function SessionForm({
  materials,
  minutesLeft,
  defaultLanguage,
}: Props) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>(
    materials.length === 1 ? [materials[0].id] : [],
  );
  const [durationSec, setDurationSec] = useState<number>(300);
  const [persona, setPersona] = useState<PersonaKey>(DEFAULT_PERSONA);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  const fits = (d: number) => d / 60 <= minutesLeft;
  const noMinutes = !DURATIONS.some(fits);

  function toggle(id: string) {
    setSelected((cur) =>
      cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id],
    );
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(undefined);
    if (selected.length === 0) return setError("Choose at least one material");
    if (selected.length > MAX_MATERIALS)
      return setError(`Choose at most ${MAX_MATERIALS} materials`);

    const form = new FormData(e.currentTarget);
    setPending(true);
    try {
      // The server writes the question plan with AI, which can take 10 to 30 seconds.
      const created = await apiFetch<{ id: string }>("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          materialIds: selected,
          mode: form.get("mode"),
          language: form.get("language"),
          durationSec,
          persona: form.get("persona"),
          recordingConsent: form.get("recordingConsent") === "on",
        }),
      });
      router.push(`/sessions/${created.id}`);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not create the session",
      );
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      {error ? <Alert>{error}</Alert> : null}
      {noMinutes ? (
        <Alert>
          You do not have enough practice minutes left this month for a 5-minute
          session.
        </Alert>
      ) : null}

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">
          Materials{" "}
          <span className="font-normal text-foreground/60">
            (up to {MAX_MATERIALS})
          </span>
        </legend>
        <ul className="space-y-1">
          {materials.map((m) => (
            <li key={m.id}>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={selected.includes(m.id)}
                  onChange={() => toggle(m.id)}
                />
                {m.title}
              </label>
            </li>
          ))}
        </ul>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Select id="mode" label="Mode" defaultValue="viva">
          <option value="viva">Viva (questions from your notes)</option>
          <option value="interview">Interview (CV and job description)</option>
        </Select>
        <Select id="language" label="Language" defaultValue={defaultLanguage}>
          <option value="en">English</option>
          <option value="bn">Bangla</option>
        </Select>
      </div>

      <Select
        id="persona"
        label="Examiner style"
        value={persona}
        onChange={(e) => setPersona(e.target.value as PersonaKey)}
      >
        {PERSONA_KEYS.map((key) => (
          <option key={key} value={key}>
            {PERSONAS[key].label}
          </option>
        ))}
      </Select>
      <p className="-mt-3 text-xs text-foreground/60">
        {PERSONAS[persona].summary} The style changes how the examiner speaks,
        not how you are scored.
      </p>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Length</legend>
        <div className="flex flex-wrap gap-4 text-sm">
          {DURATIONS.map((d) => (
            <label
              key={d}
              className={`flex items-center gap-2 ${fits(d) ? "" : "opacity-50"}`}
            >
              <input
                type="radio"
                name="duration"
                checked={durationSec === d}
                disabled={!fits(d)}
                onChange={() => setDurationSec(d)}
              />
              {d / 60} minutes
            </label>
          ))}
        </div>
        <p className="text-xs text-foreground/60">
          {minutesLeft} practice minutes left this month.
        </p>
      </fieldset>

      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="recordingConsent" className="mt-1" />
        <span>
          Save the audio recording of this call
          <span className="block text-xs text-foreground/60">
            Optional. Stored privately so you can replay it; only you can
            listen. You can delete it any time.
          </span>
        </span>
      </label>

      <Button type="submit" disabled={pending || noMinutes}>
        {pending ? "Preparing your questions…" : "Create session"}
      </Button>
      {pending ? (
        <p role="status" className="text-sm text-foreground/60">
          The examiner is reading your material. This can take up to half a
          minute.
        </p>
      ) : null}
    </form>
  );
}
