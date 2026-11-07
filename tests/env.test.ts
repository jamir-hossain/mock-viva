import { describe, expect, it } from "vitest";
import { parseEnv, parseLlmEnv } from "@/lib/env";

const valid = {
  MONGODB_URI: "mongodb://localhost/x",
  AUTH_SECRET: "s",
  LLM_PROVIDER: "claude",
  LLM_API_KEY: "k",
  LLM_MODEL: "m",
  VOICE_PROVIDER: "gemini",
  VOICE_API_KEY: "k",
  VOICE_MODEL: "m",
};

describe("parseEnv", () => {
  it("accepts a complete configuration", () => {
    expect(parseEnv(valid).LLM_PROVIDER).toBe("claude");
  });

  it("rejects an unknown LLM provider", () => {
    expect(() => parseEnv({ ...valid, LLM_PROVIDER: "gpt" })).toThrow(
      /LLM_PROVIDER/,
    );
  });

  it.each(["claude", "openrouter"])("rejects %s as VOICE_PROVIDER", (p) => {
    expect(() => parseEnv({ ...valid, VOICE_PROVIDER: p })).toThrow(
      /cannot do live voice/,
    );
  });

  it("lists every missing key in one error", () => {
    let message = "";
    try {
      parseEnv({
        ...valid,
        LLM_API_KEY: "",
        VOICE_MODEL: undefined,
        MONGODB_URI: " ",
      });
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toMatch(/LLM_API_KEY/);
    expect(message).toMatch(/VOICE_MODEL/);
    expect(message).toMatch(/MONGODB_URI/);
  });
});

describe("parseLlmEnv", () => {
  it("does not need voice keys", () => {
    const { LLM_PROVIDER, LLM_API_KEY, LLM_MODEL } = valid;
    expect(
      parseLlmEnv({ LLM_PROVIDER, LLM_API_KEY, LLM_MODEL }).LLM_MODEL,
    ).toBe("m");
  });

  it("fails without a model", () => {
    expect(() =>
      parseLlmEnv({ LLM_PROVIDER: "claude", LLM_API_KEY: "k" }),
    ).toThrow(/LLM_MODEL/);
  });
});
