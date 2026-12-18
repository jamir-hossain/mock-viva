import { apiFetch, ApiClientError } from '@/lib/api-client';
import type { CallApi, StartResult } from './call-controller';

// The call controller's view of our API (browser side).
export const callApi: CallApi = {
   start: (id) =>
      apiFetch<StartResult>(`/api/sessions/${id}/start`, { method: 'POST' }),

   async saveTurns(id, turns) {
      try {
         await apiFetch(`/api/sessions/${id}/turns`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
               turns: turns.map(
                  ({ seq, speaker, text, startedAtMs, endedAtMs }) => ({
                     seq,
                     speaker,
                     text,
                     startedAtMs: Math.round(startedAtMs),
                     endedAtMs: Math.round(endedAtMs),
                  }),
               ),
            }),
         });

         return 'ok';
      } catch (err) {
         // 400/404/409 will never succeed on retry (bad data, or the time window has closed).
         if (
            err instanceof ApiClientError &&
            [400, 404, 409].includes(err.status)
         )
            return 'rejected';

         throw err;
      }
   },

   async uploadRecording(id, recording) {
      const { uploadUrl } = await apiFetch<{ uploadUrl: string }>(
         `/api/sessions/${id}/recording/upload-url`,
         {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
               mimeType: recording.mimeType,
               sizeBytes: recording.blob.size,
            }),
         },
      );

      // Straight to storage, so the file never passes through our server. The Content-Type must be the one
      // the link was signed for.
      const put = await fetch(uploadUrl, {
         method: 'PUT',
         headers: { 'Content-Type': recording.mimeType },
         body: recording.blob,
      });

      if (!put.ok) throw new Error(`Upload failed (${put.status})`);

      await apiFetch(`/api/sessions/${id}/recording/complete`, {
         method: 'POST',
         headers: { 'Content-Type': 'application/json' },
         body: JSON.stringify({ durationSec: recording.durationSec }),
      });
   },

   async end(id, reason) {
      await apiFetch(`/api/sessions/${id}/end`, {
         method: 'POST',
         headers: { 'Content-Type': 'application/json' },
         body: JSON.stringify({ reason }),
      });
   },
};

// Asks for permission now (so a refusal is known before the session starts), then lets go of the mic.
export async function requestMicrophone(): Promise<void> {
   if (!navigator.mediaDevices?.getUserMedia)
      throw new Error('Microphone not available');
   const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
   stream.getTracks().forEach((track) => track.stop());
}
