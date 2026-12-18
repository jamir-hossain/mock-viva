'use client';

import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/feedback';
import { apiFetch } from '@/lib/api-client';

type Playback = { url: string; durationSec: number | null };

// A recording made by MediaRecorder (webm) has no length in its header, so the browser reports an
// infinite duration and the seek bar does not work. Seeking far past the end once makes the browser
// measure the file; then it is put back at the start. (Found with a real recording on 2026-11-08.)
function measureUnknownDuration(audio: HTMLAudioElement) {
   if (audio.duration !== Infinity) return;
   const back = () => {
      audio.removeEventListener('timeupdate', back);
      audio.currentTime = 0;
   };
   audio.addEventListener('timeupdate', back);
   audio.currentTime = 1e101;
}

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
      <Card className="space-y-2 p-4">
         <h2 className="text-sm font-semibold">Your recorded conversation</h2>
         <audio
            controls
            preload="metadata"
            src={playback.url}
            className="w-full"
            onLoadedMetadata={(e) => measureUnknownDuration(e.currentTarget)}
            onError={() => setAttempt((n) => (n === 0 ? 1 : n))}
         />
      </Card>
   );
}
