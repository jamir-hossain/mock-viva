"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/feedback";
import { apiFetch } from "@/lib/api-client";

type Playback = { url: string; durationSec: number | null };

// Shows the player only if this session has a saved recording. The link is short-lived (5 minutes),
// so when the browser reports that it can no longer play it, a fresh link is asked for once.
export function RecordingPlayer({ id }: { id: string }) {
  const [playback, setPlayback] = useState<Playback | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    apiFetch<Playback>(`/api/sessions/${id}/recording`)
      .then((result) => !cancelled && setPlayback(result))
      // A 404 just means no recording was saved; any other problem also simply hides the player.
      .catch(() => !cancelled && setPlayback(null));
    return () => {
      cancelled = true;
    };
  }, [id, attempt]);

  if (!playback) return null;
  return (
    <Card className="space-y-2">
      <h2 className="font-medium">Your recording</h2>
      <audio
        controls
        preload="metadata"
        src={playback.url}
        className="w-full"
        onError={() => setAttempt((n) => (n === 0 ? 1 : n))}
      />
    </Card>
  );
}
