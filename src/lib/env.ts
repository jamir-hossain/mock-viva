import { z } from 'zod';

const LLM_PROVIDERS = ['claude', 'openai', 'gemini', 'openrouter'] as const;
// Claude and OpenRouter have no real-time speech-to-speech API, so they are text-only.
const VOICE_PROVIDERS = ['gemini', 'openai'] as const;

const required = (name: string) =>
   z.string().trim().min(1, `${name} is required`);

const envSchema = z
   .object({
      MONGODB_URI: required('MONGODB_URI'),
      AUTH_SECRET: required('AUTH_SECRET'),
      LLM_PROVIDER: z.enum(LLM_PROVIDERS, {
         error: `LLM_PROVIDER must be one of: ${LLM_PROVIDERS.join(', ')}`,
      }),
      LLM_API_KEY: required('LLM_API_KEY'),
      LLM_MODEL: required('LLM_MODEL'),
      VOICE_PROVIDER: z.enum(VOICE_PROVIDERS, {
         error: `VOICE_PROVIDER must be one of: ${VOICE_PROVIDERS.join(', ')} (claude and openrouter cannot do live voice)`,
      }),
      VOICE_API_KEY: required('VOICE_API_KEY'),
      VOICE_MODEL: required('VOICE_MODEL'),
   })
   .passthrough();

export type Env = z.infer<typeof envSchema>;

// Collects every problem so one startup error lists everything to fix.
export function parseEnv(source: Record<string, string | undefined>): Env {
   const result = envSchema.safeParse(source);

   if (result.success) return result.data;

   const lines = result.error.issues.map(
      (i) => `  - ${i.path.join('.')}: ${i.message}`,
   );

   throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`);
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
      (i) => `  - ${i.path.join('.')}: ${i.message}`,
   );

   throw new Error(`Invalid LLM configuration:\n${lines.join('\n')}`);
}

// The live-voice settings only, checked when a call starts.
const voiceEnvSchema = envSchema
   .pick({
      VOICE_PROVIDER: true,
      VOICE_API_KEY: true,
      VOICE_MODEL: true,
   })
   .extend({
      // OpenAI Realtime only. The speech-to-text model that writes the student's captions (the voice
      // model itself listens to raw audio), and the examiner's voice. Empty means the defaults below.
      OPENAI_TRANSCRIBE_MODEL: z.string().trim().optional(),
      OPENAI_VOICE: z.string().trim().optional(),
   });
export type VoiceEnv = z.infer<typeof voiceEnvSchema>;

export function parseVoiceEnv(
   source: Record<string, string | undefined>,
): VoiceEnv {
   const result = voiceEnvSchema.safeParse(source);

   if (result.success) return result.data;

   const lines = result.error.issues.map(
      (i) => `  - ${i.path.join('.')}: ${i.message}`,
   );

   throw new Error(`Invalid voice configuration:\n${lines.join('\n')}`);
}

// Cloudflare R2, for call recordings. R2_ENDPOINT is the S3 API address (it contains the account id).
// R2_DEFAULT_REGION and R2_PUBLIC_URL are deliberately not read: R2 only uses the region "auto", and
// recordings are private, so there is no public URL to use.
const storageEnvSchema = z
   .object({
      // Either the account id (the Cloudflare address is built from it) or a full R2_ENDPOINT.
      R2_ACCOUNT_ID: z.string().trim().optional(),
      R2_ENDPOINT: z.string().trim().optional(),
      R2_ACCESS_KEY_ID: required('R2_ACCESS_KEY_ID'),
      R2_SECRET_ACCESS_KEY: required('R2_SECRET_ACCESS_KEY'),
      R2_BUCKET: required('R2_BUCKET'),
   })
   .refine((v) => Boolean(v.R2_ACCOUNT_ID || v.R2_ENDPOINT), {
      path: ['R2_ENDPOINT'],
      message: 'set R2_ENDPOINT (or R2_ACCOUNT_ID)',
   });
export type StorageEnv = z.infer<typeof storageEnvSchema>;

export function parseStorageEnv(
   source: Record<string, string | undefined>,
): StorageEnv {
   const result = storageEnvSchema.safeParse(source);

   if (result.success) return result.data;

   const lines = result.error.issues.map(
      (i) => `  - ${i.path.join('.')}: ${i.message}`,
   );

   throw new Error(`Invalid storage configuration:\n${lines.join('\n')}`);
}
