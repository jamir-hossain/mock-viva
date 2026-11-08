import { describe, expect, it } from "vitest";
import { llmRatesFor, voiceRatesFor } from "@/services/costs/pricing";
import {
  llmCostUsd,
  mergeCost,
  voiceCostForSession,
  voiceCostUsd,
} from "@/services/costs/session-cost";

const noEnv = {};

describe("pricing table (copied from the Gemini pricing page on 2026-11-08)", () => {
  it("knows the voice model in use: audio in $0.005 and audio out $0.018 a minute", () => {
    expect(voiceRatesFor("gemini", "gemini-3.8-live", noEnv)).toEqual({
      inputPerMinuteUsd: 0.005,
      outputPerMinuteUsd: 0.018,
    });
  });

  it("knows the text model in use: $0.15 in and $1.25 out per million tokens", () => {
    expect(llmRatesFor("gemini", "gemini-3.5-flash-lite", noEnv)).toEqual({
      inputPerMillionUsd: 0.15,
      outputPerMillionUsd: 1.25,
    });
  });

  it("returns null for a model it does not know, instead of guessing", () => {
    expect(voiceRatesFor("openai", "some-realtime-model", noEnv)).toBeNull();
    expect(llmRatesFor("openrouter", "vendor/model", noEnv)).toBeNull();
    expect(llmRatesFor(undefined, undefined, noEnv)).toBeNull();
  });
});

describe("prices set in .env", () => {
  it("price a model that is not in the table", () => {
    const env = {
      COST_LLM_INPUT_USD_PER_MTOK: "0.5",
      COST_LLM_OUTPUT_USD_PER_MTOK: "2",
    };
    expect(llmRatesFor("openrouter", "vendor/model", env)).toEqual({
      inputPerMillionUsd: 0.5,
      outputPerMillionUsd: 2,
    });
    const voice = {
      COST_VOICE_INPUT_USD_PER_MIN: "0.01",
      COST_VOICE_OUTPUT_USD_PER_MIN: "0.03",
    };
    expect(voiceRatesFor("openai", "rt", voice)).toEqual({
      inputPerMinuteUsd: 0.01,
      outputPerMinuteUsd: 0.03,
    });
  });

  it("win over the table, and fill in only the half that is set", () => {
    expect(
      voiceRatesFor("gemini", "gemini-3.8-live", {
        COST_VOICE_OUTPUT_USD_PER_MIN: "0.02",
      }),
    ).toEqual({ inputPerMinuteUsd: 0.005, outputPerMinuteUsd: 0.02 });
  });

  it("need both halves for an unknown model; a bad or negative value is ignored", () => {
    expect(
      llmRatesFor("x", "y", { COST_LLM_INPUT_USD_PER_MTOK: "1" }),
    ).toBeNull();
    expect(
      llmRatesFor("gemini", "gemini-3.5-flash-lite", {
        COST_LLM_INPUT_USD_PER_MTOK: "abc",
        COST_LLM_OUTPUT_USD_PER_MTOK: "-1",
      }),
    ).toEqual({
      inputPerMillionUsd: 0.15,
      outputPerMillionUsd: 1.25,
    });
  });
});

describe("llmCostUsd", () => {
  const rates = { inputPerMillionUsd: 0.15, outputPerMillionUsd: 1.25 };

  it("charges input and output tokens: the real call's plan and scoring", () => {
    // plan: 11,913 in and 696 out; scoring: 3,615 in and 843 out (the call of 2026-11-08)
    expect(
      llmCostUsd(rates, { inputTokens: 11_913, outputTokens: 696 }),
    ).toBeCloseTo(0.002657, 6);
    expect(
      llmCostUsd(rates, { inputTokens: 3_615, outputTokens: 843 }),
    ).toBeCloseTo(0.001596, 6);
  });

  it("is null without a price, and 0 for no tokens", () => {
    expect(
      llmCostUsd(null, { inputTokens: 1000, outputTokens: 1000 }),
    ).toBeNull();
    expect(llmCostUsd(rates, { inputTokens: 0, outputTokens: 0 })).toBe(0);
  });
});

describe("voiceCostUsd", () => {
  const rates = { inputPerMinuteUsd: 0.005, outputPerMinuteUsd: 0.018 };
  const words = (n: number) =>
    Array.from({ length: n }, (_, i) => `w${i}`).join(" ");

  it("charges the whole call as audio in, and the examiner's estimated speaking time as audio out", () => {
    // 5 minutes of call; the examiner said 150 words = 60 s at 2.5 words a second
    const cost = voiceCostUsd(rates, {
      secondsUsed: 300,
      examinerTexts: [words(150)],
    });
    expect(cost).toBeCloseTo(5 * 0.005 + 1 * 0.018, 6);
  });

  it("never lets the examiner speak for longer than the call lasted", () => {
    // 6,000 words would be 40 minutes of speech in a 1-minute call
    const cost = voiceCostUsd(rates, {
      secondsUsed: 60,
      examinerTexts: [words(6000)],
    });
    expect(cost).toBeCloseTo(0.005 + 0.018, 6);
  });

  it("is null without a price, and counts Bangla words whole", () => {
    expect(
      voiceCostUsd(null, { secondsUsed: 60, examinerTexts: [] }),
    ).toBeNull();
    const bangla = voiceCostUsd(rates, {
      secondsUsed: 60,
      examinerTexts: ["আপনি কীভাবে এটি করেছিলেন"],
    });
    expect(bangla).toBeGreaterThan(0.005); // 4 words counted, not split at the vowel signs
  });
});

describe("voiceCostForSession", () => {
  it("uses the provider and model the call really used", () => {
    const cost = voiceCostForSession(
      {
        secondsUsed: 120,
        voiceProvider: "gemini",
        voiceModel: "gemini-3.8-live",
      },
      [],
    );
    expect(cost).toBeCloseTo(2 * 0.005, 6);
  });

  it("is 0 for a session whose call never ran, and null for a model with no known price", () => {
    expect(voiceCostForSession({}, [])).toBe(0);
    expect(
      voiceCostForSession(
        { secondsUsed: 60, voiceProvider: "openai", voiceModel: "unknown" },
        [],
      ),
    ).toBeNull();
  });
});

describe("mergeCost", () => {
  it("starts with the plan and adds the voice and the scoring later", () => {
    const afterPlan = mergeCost(undefined, { plan: 0.002 });
    expect(afterPlan).toEqual({
      planUsd: 0.002,
      totalUsd: 0.002,
      unpriced: [],
    });
    const done = mergeCost(afterPlan, { voice: 0.04, evaluation: 0.0016 });
    expect(done).toEqual({
      planUsd: 0.002,
      voiceUsd: 0.04,
      evaluationUsd: 0.0016,
      totalUsd: 0.0436,
      unpriced: [],
    });
  });

  it("setting a part again replaces it and never counts it twice (a retried scoring)", () => {
    const failed = mergeCost({ planUsd: 0.002 }, { voice: 0.04 }); // voice stored when scoring failed
    expect(failed.totalUsd).toBe(0.042);
    const retried = mergeCost(failed, { voice: 0.04, evaluation: 0.0016 });
    expect(retried.totalUsd).toBe(0.0436);
    expect(
      mergeCost(retried, { voice: 0.04, evaluation: 0.0016 }).totalUsd,
    ).toBe(0.0436);
  });

  it("marks a part that could not be priced and leaves it out of the total", () => {
    const cost = mergeCost(
      { planUsd: 0.002 },
      { voice: null, evaluation: 0.001 },
    );
    expect(cost.unpriced).toEqual(["voice"]);
    expect(cost.totalUsd).toBe(0.003);
    expect(cost.voiceUsd).toBeNull();
  });

  it("a part priced later (after prices were added to .env) clears its unpriced mark", () => {
    const first = mergeCost(undefined, { voice: null });
    expect(first.unpriced).toEqual(["voice"]);
    expect(mergeCost(first, { voice: 0.03 }).unpriced).toEqual([]);
  });

  it("rounds to eight decimals so floating point noise never reaches the database", () => {
    expect(mergeCost({ planUsd: 0.1 }, { voice: 0.2 }).totalUsd).toBe(0.3);
  });
});
