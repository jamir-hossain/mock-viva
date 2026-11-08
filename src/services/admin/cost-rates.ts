// Prices are never built in (they change, and the plan says not to guess them). The team copies the
// current numbers from the provider's price page into .env; with none set, no cost is estimated.
export type CostRates = {
  voiceUsdPerMinute: number | null;
  llmInputUsdPerMillionTokens: number | null;
  llmOutputUsdPerMillionTokens: number | null;
};

const rate = (value: string | undefined): number | null => {
  if (value === undefined || value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

export function getCostRates(env = process.env): CostRates {
  return {
    voiceUsdPerMinute: rate(env.COST_VOICE_USD_PER_MINUTE),
    llmInputUsdPerMillionTokens: rate(env.COST_LLM_INPUT_USD_PER_MTOK),
    llmOutputUsdPerMillionTokens: rate(env.COST_LLM_OUTPUT_USD_PER_MTOK),
  };
}

// Sums the parts that have a price. Returns null if none has, so "unknown" is not shown as "$0".
export function estimateCostUsd(
  rates: CostRates,
  usage: { voiceMinutes: number; inputTokens: number; outputTokens: number },
): number | null {
  const parts = [
    rates.voiceUsdPerMinute === null
      ? null
      : usage.voiceMinutes * rates.voiceUsdPerMinute,
    rates.llmInputUsdPerMillionTokens === null
      ? null
      : (usage.inputTokens / 1_000_000) * rates.llmInputUsdPerMillionTokens,
    rates.llmOutputUsdPerMillionTokens === null
      ? null
      : (usage.outputTokens / 1_000_000) * rates.llmOutputUsdPerMillionTokens,
  ].filter((p): p is number => p !== null);
  if (parts.length === 0) return null;
  return Math.round(parts.reduce((a, b) => a + b, 0) * 10_000) / 10_000;
}
