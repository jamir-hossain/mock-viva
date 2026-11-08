import { describe, expect, it } from "vitest";
import { estimateCostUsd, getCostRates } from "@/services/admin/cost-rates";

const usage = {
  voiceMinutes: 10,
  inputTokens: 2_000_000,
  outputTokens: 500_000,
};

describe("getCostRates", () => {
  it("reads prices from the environment and ignores empty or invalid values", () => {
    expect(
      getCostRates({
        COST_VOICE_USD_PER_MINUTE: "0.012",
        COST_LLM_INPUT_USD_PER_MTOK: "",
        COST_LLM_OUTPUT_USD_PER_MTOK: "abc",
      } as never),
    ).toEqual({
      voiceUsdPerMinute: 0.012,
      llmInputUsdPerMillionTokens: null,
      llmOutputUsdPerMillionTokens: null,
    });
    expect(
      getCostRates({ COST_VOICE_USD_PER_MINUTE: "-1" } as never)
        .voiceUsdPerMinute,
    ).toBeNull();
  });
});

describe("estimateCostUsd", () => {
  it("adds the parts that have a price", () => {
    const rates = {
      voiceUsdPerMinute: 0.01,
      llmInputUsdPerMillionTokens: 0.5,
      llmOutputUsdPerMillionTokens: 2,
    };
    // 0.10 + 1.00 + 1.00
    expect(estimateCostUsd(rates, usage)).toBe(2.1);
    expect(
      estimateCostUsd({ ...rates, llmInputUsdPerMillionTokens: null }, usage),
    ).toBe(1.1);
  });

  it("is null, not 0, when no price is known", () => {
    const none = {
      voiceUsdPerMinute: null,
      llmInputUsdPerMillionTokens: null,
      llmOutputUsdPerMillionTokens: null,
    };
    expect(estimateCostUsd(none, usage)).toBeNull();
  });
});
