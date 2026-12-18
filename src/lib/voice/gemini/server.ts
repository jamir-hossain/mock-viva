import { GoogleGenAI, Modality } from '@google/genai';
import { ApiError } from '@/lib/errors';
import type { VoiceProviderServer } from '../types';

// The token may be used to open a new connection only for a short time after it is issued,
// and stops working a little after the session's end time.
const NEW_CONNECTION_WINDOW_MS = 2 * 60 * 1000;
const EXPIRY_GRACE_MS = 30 * 1000;

export function createGeminiServer(config: {
   apiKey: string;
   model: string;
}): VoiceProviderServer {
   // Ephemeral tokens are only available on the v1alpha API (Gemini Live docs).
   const client = new GoogleGenAI({
      apiKey: config.apiKey,
      apiVersion: 'v1alpha',
   });

   return {
      name: 'gemini',
      model: config.model,
      // Unverified: whether the browser can read constraints locked into the token. Keep answers out.
      keepsInstructionsOnServer: false,

      async createClientToken({ language, instructions, expiresAt }) {
         const tokenExpiresAt = new Date(expiresAt.getTime() + EXPIRY_GRACE_MS);
         try {
            const token = await client.authTokens.create({
               config: {
                  uses: 1,
                  expireTime: tokenExpiresAt.toISOString(),
                  newSessionExpireTime: new Date(
                     Date.now() + NEW_CONNECTION_WINDOW_MS,
                  ).toISOString(),
                  // The settings are locked into the token, so the browser cannot change them.
                  liveConnectConstraints: {
                     model: config.model,
                     config: {
                        responseModalities: [Modality.AUDIO],
                        systemInstruction: instructions,
                        inputAudioTranscription: {},
                        outputAudioTranscription: {},
                     },
                  },
               },
            });

            if (!token.name) throw new Error('Gemini returned no token');

            return {
               token: token.name,
               expiresAt: tokenExpiresAt,
               connectOptions: {
                  model: config.model,
                  apiVersion: 'v1alpha',
                  language,
               },
            };
         } catch (err) {
            // Log the provider's message on the server only; it may contain request details.
            console.error(
               '[voice] gemini token creation failed:',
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
