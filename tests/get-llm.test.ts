import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/ai/providers/gemini", () => ({
  createGeminiProvider: (c: { model: string }) => ({
    name: "gemini",
    model: c.model,
  }),
}));
vi.mock("@/lib/ai/providers/claude", () => ({
  createClaudeProvider: (c: { model: string }) => ({
    name: "claude",
    model: c.model,
  }),
}));

vi.mock("@/lib/ai/providers/openai", () => ({
  createOpenAiProvider: (c: { model: string }) => ({
    name: "openai",
    model: c.model,
  }),
}));

vi.mock("@/lib/ai/providers/openrouter", () => ({
  createOpenRouterProvider: (c: { model: string }) => ({
    name: "openrouter",
    model: c.model,
  }),
}));

import { getLlm, resetLlmForTests } from "@/lib/ai/llm";

const saved = { ...process.env };
beforeEach(() => {
  resetLlmForTests();
  process.env.LLM_PROVIDER = "claude";
  process.env.LLM_API_KEY = "k";
  process.env.LLM_MODEL = "m1";
});
afterEach(() => {
  process.env = { ...saved };
});

describe("getLlm", () => {
  it("builds the provider named in LLM_PROVIDER and caches it", () => {
    const a = getLlm();
    expect(a).toMatchObject({ name: "claude", model: "m1" });
    expect(getLlm()).toBe(a);
  });

  it("builds the Gemini provider when LLM_PROVIDER is gemini", () => {
    process.env.LLM_PROVIDER = "gemini";
    expect(getLlm()).toMatchObject({ name: "gemini", model: "m1" });
  });

  it("builds the OpenAI provider when LLM_PROVIDER is openai", () => {
    process.env.LLM_PROVIDER = "openai";
    expect(getLlm()).toMatchObject({ name: "openai", model: "m1" });
  });

  it("fails clearly when configuration is missing", () => {
    delete process.env.LLM_MODEL;
    expect(() => getLlm()).toThrow(/LLM_MODEL/);
  });

  it("builds the OpenRouter provider when LLM_PROVIDER is openrouter", () => {
    process.env.LLM_PROVIDER = "openrouter";
    expect(getLlm()).toMatchObject({ name: "openrouter", model: "m1" });
  });

  it("rejects a provider name that does not exist", () => {
    process.env.LLM_PROVIDER = "nope";
    expect(() => getLlm()).toThrow(/LLM_PROVIDER/);
  });
});
