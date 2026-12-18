import { z } from 'zod';
import { ApiError } from '@/lib/errors';
import type { VoiceProviderServer } from '../types';

// Checked against the OpenAI Realtime docs on 2026-11-08: POST /v1/realtime/client_secrets returns a
// short-lived key (`ek_...`) that the browser uses to open the WebSocket. The main key never leaves
// the server.
const ENDPOINT = 'https://api.openai.com/v1/realtime/client_secrets';
const TIMEOUT_MS = 15_000;

// The key only has to last until the browser connects, which it does at once after /start.
const CONNECT_WINDOW_SECONDS = 120;

// Audio both ways is 16-bit PCM at 24 kHz mono.
export const OPENAI_SAMPLE_RATE = 24000;

// Documented as a current (not deprecated) transcription model on 2026-11-08. A name here would go
// stale, so it can be changed with OPENAI_TRANSCRIBE_MODEL without a code change.
export const DEFAULT_TRANSCRIBE_MODEL = 'gpt-transcribe';

const tokenResponseSchema = z.object({
   value: z.string().min(1),
   expires_at: z.number(),
});

export function createOpenAiServer(config: {
   apiKey: string;
   model: string;
   transcribeModel?: string;
   voice?: string;
   // Only for tests.
   fetchImpl?: typeof fetch;
}): VoiceProviderServer {
   const doFetch = config.fetchImpl ?? fetch;
   const transcribeModel = config.transcribeModel || DEFAULT_TRANSCRIBE_MODEL;

   return {
      name: 'openai',
      model: config.model,
      // Not verified: the docs say a client "can override" session settings, so a modified browser may
      // be able to read or replace the instructions. Keep the expected answers out of them.
      keepsInstructionsOnServer: false,

      async createClientToken({ language, instructions }) {
         const body = {
            expires_after: {
               anchor: 'created_at',
               seconds: CONNECT_WINDOW_SECONDS,
            },
            session: {
               type: 'realtime',
               model: config.model,
               instructions,
               output_modalities: ['audio'],
               audio: {
                  input: {
                     format: { type: 'audio/pcm', rate: OPENAI_SAMPLE_RATE },
                     // The language hint helps with Bangla; the model otherwise guesses from the audio.
                     transcription: { model: transcribeModel, language },
                     // The server detects when the student starts and stops speaking, answers by itself and
                     // stops the examiner when the student interrupts.
                     turn_detection: {
                        type: 'server_vad',
                        create_response: true,
                        interrupt_response: true,
                     },
                  },
                  output: {
                     format: { type: 'audio/pcm', rate: OPENAI_SAMPLE_RATE },
                     ...(config.voice ? { voice: config.voice } : {}),
                  },
               },
            },
         };

         try {
            const res = await doFetch(ENDPOINT, {
               method: 'POST',
               headers: {
                  Authorization: `Bearer ${config.apiKey}`,
                  'Content-Type': 'application/json',
               },
               body: JSON.stringify(body),
               signal: AbortSignal.timeout(TIMEOUT_MS),
            });

            if (!res.ok) {
               const detail = await res.text().catch(() => '');

               throw new Error(`HTTP ${res.status} ${detail.slice(0, 300)}`);
            }
            const token = tokenResponseSchema.parse(await res.json());

            return {
               token: token.value,
               expiresAt: new Date(token.expires_at * 1000),
               connectOptions: {
                  model: config.model,
                  language,
                  sampleRate: OPENAI_SAMPLE_RATE,
               },
            };
         } catch (err) {
            // Log the provider's message on the server only; it may contain request details.
            console.error(
               '[voice] openai token creation failed:',
               (err as Error).message,
            );

            throw new ApiError(
               502,
               'AI_PROVIDER_ERROR',
               'The voice service is unavailable. Try again.',
            );
         }
      },
   };
}
