import { z } from "zod";

const LLM_PROVIDERS = ["claude", "openai", "gemini", "openrouter"] as const;
// Claude and OpenRouter have no real-time speech-to-speech API, so they are text-only.
const VOICE_PROVIDERS = ["gemini", "openai"] as const;

const required = (name: string) =>
  z.string().trim().min(1, `${name} is required`);

const envSchema = z
  .object({
    MONGODB_URI: required("MONGODB_URI"),
    AUTH_SECRET: required("AUTH_SECRET"),
    LLM_PROVIDER: z.enum(LLM_PROVIDERS, {
      error: `LLM_PROVIDER must be one of: ${LLM_PROVIDERS.join(", ")}`,
    }),
    LLM_API_KEY: required("LLM_API_KEY"),
    LLM_MODEL: required("LLM_MODEL"),
    VOICE_PROVIDER: z.enum(VOICE_PROVIDERS, {
      error: `VOICE_PROVIDER must be one of: ${VOICE_PROVIDERS.join(", ")} (claude and openrouter cannot do live voice)`,
    }),
    VOICE_API_KEY: required("VOICE_API_KEY"),
    VOICE_MODEL: required("VOICE_MODEL"),
  })
  .passthrough();

export type Env = z.infer<typeof envSchema>;

// Collects every problem so one startup error lists everything to fix.
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (result.success) return result.data;

  const lines = result.error.issues.map(
    (i) => `  - ${i.path.join(".")}: ${i.message}`,
  );
  throw new Error(`Invalid environment configuration:\n${lines.join("\n")}`);
}

// The text-AI settings only, so the LLM can be used before the voice keys exist.
const llmEnvSchema = envSchema.pick({
  LLM_PROVIDER: true,
  LLM_API_KEY: true,
  LLM_MODEL: true,
});
export type LlmEnv = z.infer<typeof llmEnvSchema>;

export function parseLlmEnv(
  source: Record<string, string | undefined>,
): LlmEnv {
  const result = llmEnvSchema.safeParse(source);
  if (result.success) return result.data;

  const lines = result.error.issues.map(
    (i) => `  - ${i.path.join(".")}: ${i.message}`,
  );
  throw new Error(`Invalid LLM configuration:\n${lines.join("\n")}`);
}

// The live-voice settings only, checked when a call starts.
const voiceEnvSchema = envSchema.pick({
  VOICE_PROVIDER: true,
  VOICE_API_KEY: true,
  VOICE_MODEL: true,
});
export type VoiceEnv = z.infer<typeof voiceEnvSchema>;

export function parseVoiceEnv(
  source: Record<string, string | undefined>,
): VoiceEnv {
  const result = voiceEnvSchema.safeParse(source);
  if (result.success) return result.data;

  const lines = result.error.issues.map(
    (i) => `  - ${i.path.join(".")}: ${i.message}`,
  );
  throw new Error(`Invalid voice configuration:\n${lines.join("\n")}`);
}
