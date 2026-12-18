import type { VoiceProviderClient } from './types';

// Browser counterpart of getVoiceProvider(): picks the client for the provider the server named.
export async function createVoiceClient(
   provider: string,
): Promise<VoiceProviderClient> {
   if (provider === 'gemini') {
      const { createGeminiClient } = await import('./gemini/client');

      return createGeminiClient();
   }
   if (provider === 'openai') {
      const { createOpenAiClient } = await import('./openai/client');

      return createOpenAiClient();
   }

   throw new Error(
      `Voice provider "${provider}" is not supported in the browser yet`,
   );
}
