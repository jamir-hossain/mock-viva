import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const create = vi.hoisted(() => vi.fn());
const ctor = vi.hoisted(() => vi.fn());
vi.mock("@google/genai", () => ({
  Modality: { AUDIO: "AUDIO" },
  GoogleGenAI: class {
    authTokens = { create };
    constructor(opts: unknown) {
      ctor(opts);
    }
  },
}));

import { createGeminiServer } from "@/lib/voice/gemini/server";
import { getVoiceProvider, resetVoiceForTests } from "@/lib/voice";
import { parseVoiceEnv } from "@/lib/env";

describe("gemini server provider", () => {
  const expiresAt = new Date("2026-11-10T10:05:00Z");
  const provider = () =>
    createGeminiServer({ apiKey: "k", model: "live-model" });

  beforeEach(() => {
    create.mockReset();
    ctor.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("uses the v1alpha API required for ephemeral tokens", () => {
    provider();
    expect(ctor).toHaveBeenCalledWith({ apiKey: "k", apiVersion: "v1alpha" });
  });

  it("mints a single-use token with the instructions locked in, and returns only token data", async () => {
    create.mockResolvedValue({ name: "auth_tokens/abc" });
    const out = await provider().createClientToken({
      sessionId: "s1",
      language: "bn",
      instructions: "SECRET INSTRUCTIONS",
      expiresAt,
    });
    const config = create.mock.calls[0][0].config;
    expect(config.uses).toBe(1);
    expect(config.expireTime).toBe("2026-11-10T10:05:30.000Z"); // 30 s after the end time
    expect(config.liveConnectConstraints).toEqual({
      model: "live-model",
      config: {
        responseModalities: ["AUDIO"],
        systemInstruction: "SECRET INSTRUCTIONS",
        inputAudioTranscription: {},
        outputAudioTranscription: {},
      },
    });
    expect(out.token).toBe("auth_tokens/abc");
    // Nothing the browser receives contains the instructions.
    expect(JSON.stringify(out)).not.toContain("SECRET");
    expect(out.connectOptions).toEqual({
      model: "live-model",
      apiVersion: "v1alpha",
      language: "bn",
    });
  });

  it("limits how long a new connection can be opened", async () => {
    create.mockResolvedValue({ name: "t" });
    vi.useFakeTimers({
      toFake: ["Date"],
      now: new Date("2026-11-10T10:00:00Z"),
    });
    await provider().createClientToken({
      sessionId: "s",
      language: "en",
      instructions: "i",
      expiresAt,
    });
    vi.useRealTimers();
    expect(create.mock.calls[0][0].config.newSessionExpireTime).toBe(
      "2026-11-10T10:02:00.000Z",
    );
  });

  it("hides provider errors behind a 502", async () => {
    create.mockRejectedValue(new Error("API key leaked in message sk-123"));
    await expect(
      provider().createClientToken({
        sessionId: "s",
        language: "en",
        instructions: "i",
        expiresAt,
      }),
    ).rejects.toMatchObject({
      status: 502,
      code: "AI_PROVIDER_ERROR",
      message: expect.not.stringContaining("sk-123"),
    });
  });

  it("does not claim the instructions are private until that is verified", () => {
    expect(provider().keepsInstructionsOnServer).toBe(false);
  });
});

describe("getVoiceProvider / parseVoiceEnv", () => {
  const saved = { ...process.env };
  beforeEach(() => {
    resetVoiceForTests();
    process.env.VOICE_PROVIDER = "gemini";
    process.env.VOICE_API_KEY = "k";
    process.env.VOICE_MODEL = "m";
  });
  afterEach(() => {
    process.env = { ...saved };
  });

  it("builds the provider named in VOICE_PROVIDER and caches it", () => {
    const p = getVoiceProvider();
    expect(p.name).toBe("gemini");
    expect(getVoiceProvider()).toBe(p);
  });

  it("fails clearly for missing config and for claude", () => {
    delete process.env.VOICE_MODEL;
    expect(() => getVoiceProvider()).toThrow(/VOICE_MODEL/);
    expect(() =>
      parseVoiceEnv({
        VOICE_PROVIDER: "claude",
        VOICE_API_KEY: "k",
        VOICE_MODEL: "m",
      }),
    ).toThrow(/cannot do live voice/);
  });

  it("builds the OpenAI provider with the optional transcription model and voice", () => {
    process.env.VOICE_PROVIDER = "openai";
    process.env.OPENAI_TRANSCRIBE_MODEL = "t-model";
    process.env.OPENAI_VOICE = "marin";
    const p = getVoiceProvider();
    expect(p).toMatchObject({ name: "openai", model: "m" });
    expect(getVoiceProvider()).toBe(p);
  });
});
