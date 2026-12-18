// What the AI providers charge. Prices change, so nothing here is a guess:
//
// - The table holds prices copied from the providers' own pricing pages on 2026-11-08 (Gemini:
//   https://ai.google.dev/gemini-api/docs/pricing). Check it when a provider changes its prices.
// - .env can override them (COST_* in .env.example), for a model that is not in the table or a new price.
// - A model with no known price gets `null` and its part of a session's cost is marked "unpriced",
//   instead of being shown as a believable number.

export type VoiceRates = {
   inputPerMinuteUsd: number;
   outputPerMinuteUsd: number;
};
export type LlmRates = {
   inputPerMillionUsd: number;
   outputPerMillionUsd: number;
};

// Live voice is charged for the audio it hears (the whole call, as the microphone streams all the time)
// and the audio it speaks. Gemini 3.8 Live: audio input $0.005 a minute, audio output $0.018 a minute.
const GEMINI_LIVE: VoiceRates = {
   inputPerMinuteUsd: 0.005,
   outputPerMinuteUsd: 0.018,
};
const VOICE_PRICES: Record<string, VoiceRates> = {
   'gemini/gemini-3.8-live': GEMINI_LIVE,
   'gemini/gemini-3.8-live-extended-thinking': GEMINI_LIVE,
   'gemini/gemini-3.1-flash-live-preview': GEMINI_LIVE,
};

// Text models are charged per million tokens. Gemini 3.5 Flash-Lite: $0.15 in, $1.25 out (thinking included).
const LLM_PRICES: Record<string, LlmRates> = {
   'gemini/gemini-3.5-flash-lite': {
      inputPerMillionUsd: 0.15,
      outputPerMillionUsd: 1.25,
   },
};

type Env = Record<string, string | undefined>;

const fromEnv = (value: string | undefined): number | null => {
   if (value === undefined || value.trim() === '') return null;
   const n = Number(value);

   return Number.isFinite(n) && n >= 0 ? n : null;
};

export function voiceRatesFor(
   provider: string | null | undefined,
   model: string | null | undefined,
   env: Env = process.env,
): VoiceRates | null {
   const input = fromEnv(env.COST_VOICE_INPUT_USD_PER_MIN);
   const output = fromEnv(env.COST_VOICE_OUTPUT_USD_PER_MIN);
   const known = VOICE_PRICES[`${provider}/${model}`];

   // A value in .env wins over the table; the other half comes from the table if there is one.
   if (input === null && output === null) return known ?? null;
   const inputPerMinuteUsd = input ?? known?.inputPerMinuteUsd;
   const outputPerMinuteUsd = output ?? known?.outputPerMinuteUsd;

   return inputPerMinuteUsd === undefined || outputPerMinuteUsd === undefined
      ? null
      : { inputPerMinuteUsd, outputPerMinuteUsd };
}

export function llmRatesFor(
   provider: string | null | undefined,
   model: string | null | undefined,
   env: Env = process.env,
): LlmRates | null {
   const input = fromEnv(env.COST_LLM_INPUT_USD_PER_MTOK);
   const output = fromEnv(env.COST_LLM_OUTPUT_USD_PER_MTOK);
   const known = LLM_PRICES[`${provider}/${model}`];

   if (input === null && output === null) return known ?? null;
   const inputPerMillionUsd = input ?? known?.inputPerMillionUsd;
   const outputPerMillionUsd = output ?? known?.outputPerMillionUsd;

   return inputPerMillionUsd === undefined || outputPerMillionUsd === undefined
      ? null
      : { inputPerMillionUsd, outputPerMillionUsd };
}
