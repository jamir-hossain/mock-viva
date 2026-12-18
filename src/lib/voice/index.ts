import { parseVoiceEnv } from '@/lib/env';
import { createGeminiServer } from './gemini/server';
import { createOpenAiServer } from './openai/server';
import type { VoiceProviderServer } from './types';

let cached: VoiceProviderServer | undefined;

// The only way services reach a voice provider (see CLAUDE.md).
export function getVoiceProvider(): VoiceProviderServer {
   if (cached) return cached;

   const env = parseVoiceEnv(process.env);
   const config = { apiKey: env.VOICE_API_KEY, model: env.VOICE_MODEL };

   switch (env.VOICE_PROVIDER) {
      case 'gemini':
         return (cached = createGeminiServer(config));
      case 'openai':
         return (cached = createOpenAiServer({
            ...config,
            transcribeModel: env.OPENAI_TRANSCRIBE_MODEL,
            voice: env.OPENAI_VOICE,
         }));
      default:
         throw new Error(
            `VOICE_PROVIDER "${env.VOICE_PROVIDER}" is not supported.`,
         );
   }
}

export function resetVoiceForTests() {
   cached = undefined;
}
