import type { VoiceProviderClient } from "./types";

// Browser counterpart of getVoiceProvider(): picks the client for the provider the server named.
export async function createVoiceClient(
  provider: string,
): Promise<VoiceProviderClient> {
  if (provider === "gemini") {
    const { createGeminiClient } = await import("./gemini/client");
    return createGeminiClient();
  }
  // The OpenAI Realtime client is planned for Week 8 (docs/dev-plan/05-roadmap.md).
  throw new Error(
    `Voice provider "${provider}" is not supported in the browser yet`,
  );
}
