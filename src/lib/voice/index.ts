import { parseVoiceEnv } from "@/lib/env";
import { createGeminiServer } from "./gemini/server";
import type { VoiceProviderServer } from "./types";

let cached: VoiceProviderServer | undefined;

// The only way services reach a voice provider (see CLAUDE.md).
export function getVoiceProvider(): VoiceProviderServer {
  if (cached) return cached;

  const env = parseVoiceEnv(process.env);
  const config = { apiKey: env.VOICE_API_KEY, model: env.VOICE_MODEL };

  switch (env.VOICE_PROVIDER) {
    case "gemini":
      return (cached = createGeminiServer(config));
    default:
      // The OpenAI Realtime adapter is planned for Week 8 (docs/dev-plan/05-roadmap.md).
      throw new Error(
        `VOICE_PROVIDER "${env.VOICE_PROVIDER}" is not implemented yet. Use "gemini".`,
      );
  }
}

export function resetVoiceForTests() {
  cached = undefined;
}
