import { describe, expect, it } from "vitest";
import { parseEnv, parseLlmEnv, parseStorageEnv } from "@/lib/env";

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

describe("parseStorageEnv", () => {
  const keys = {
    R2_ACCESS_KEY_ID: "id",
    R2_SECRET_ACCESS_KEY: "secret",
    R2_BUCKET: "bucket",
  };

  it("accepts an endpoint on its own, or an account id on its own", () => {
    expect(
      parseStorageEnv({
        ...keys,
        R2_ENDPOINT: "https://a.r2.cloudflarestorage.com",
      }).R2_ENDPOINT,
    ).toBeDefined();
    expect(
      parseStorageEnv({ ...keys, R2_ACCOUNT_ID: "abc" }).R2_ACCOUNT_ID,
    ).toBe("abc");
  });

  it("asks for an endpoint or account id, and lists missing keys", () => {
    expect(() => parseStorageEnv({ ...keys })).toThrow(/R2_ENDPOINT/);
    expect(() =>
      parseStorageEnv({ R2_ENDPOINT: "https://a.r2.cloudflarestorage.com" }),
    ).toThrow(/R2_BUCKET/);
  });

  it("treats empty values as missing", () => {
    expect(() =>
      parseStorageEnv({ ...keys, R2_BUCKET: " ", R2_ENDPOINT: "https://x" }),
    ).toThrow(/R2_BUCKET/);
  });
});
