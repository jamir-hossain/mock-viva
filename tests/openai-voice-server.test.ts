import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_TRANSCRIBE_MODEL,
  createOpenAiServer,
} from "@/lib/voice/openai/server";

const fetchMock = vi.fn<typeof fetch>();
const make = (extra = {}) =>
  createOpenAiServer({
    apiKey: "sk-main",
    model: "rt-model",
    fetchImpl: fetchMock,
    ...extra,
  });
const config = {
  sessionId: "s1",
  language: "bn" as const,
  instructions: "SECRET INSTRUCTIONS",
  expiresAt: new Date("2026-11-10T10:05:00Z"),
};
const ok = () =>
  new Response(
    JSON.stringify({ value: "ek_123", expires_at: 1_800_000_000, session: {} }),
  );

beforeEach(() => {
  fetchMock.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("openai voice server provider", () => {
  it("asks for a short-lived key with the settings locked in the request", async () => {
    fetchMock.mockResolvedValue(ok());
    await make({ voice: "marin" }).createClientToken(config);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.openai.com/v1/realtime/client_secrets");
    expect((init!.headers as Record<string, string>).Authorization).toBe(
      "Bearer sk-main",
    );
    const body = JSON.parse(init!.body as string);
    expect(body.expires_after).toEqual({ anchor: "created_at", seconds: 120 });
    expect(body.session).toMatchObject({
      type: "realtime",
      model: "rt-model",
      instructions: "SECRET INSTRUCTIONS",
      output_modalities: ["audio"],
      audio: {
        input: {
          format: { type: "audio/pcm", rate: 24000 },
          transcription: { model: DEFAULT_TRANSCRIBE_MODEL, language: "bn" },
          turn_detection: {
            type: "server_vad",
            create_response: true,
            interrupt_response: true,
          },
        },
        output: { format: { type: "audio/pcm", rate: 24000 }, voice: "marin" },
      },
    });
  });

  it("uses the configured transcription model and leaves the voice out when none is set", async () => {
    fetchMock.mockResolvedValue(ok());
    await make({ transcribeModel: "my-transcribe" }).createClientToken(config);
    const body = JSON.parse(fetchMock.mock.calls[0][1]!.body as string);
    expect(body.session.audio.input.transcription.model).toBe("my-transcribe");
    expect(body.session.audio.output.voice).toBeUndefined();
  });

  it("returns only what the browser needs: the short-lived key, never the main key or instructions", async () => {
    fetchMock.mockResolvedValue(ok());
    const out = await make().createClientToken(config);
    expect(out).toEqual({
      token: "ek_123",
      expiresAt: new Date(1_800_000_000 * 1000),
      connectOptions: { model: "rt-model", language: "bn", sampleRate: 24000 },
    });
    const text = JSON.stringify(out);
    expect(text).not.toContain("sk-main");
    expect(text).not.toContain("SECRET INSTRUCTIONS");
  });

  it("does not claim the instructions are private", () => {
    expect(make().keepsInstructionsOnServer).toBe(false);
  });

  it("502 for provider errors, bad answers and network failures, without leaking details", async () => {
    const cases = [
      () =>
        Promise.resolve(
          new Response('{"error":{"message":"bad key sk-main"}}', {
            status: 401,
          }),
        ),
      () => Promise.resolve(new Response(JSON.stringify({ nope: 1 }))),
      () => Promise.reject(new TypeError("fetch failed")),
    ];
    for (const respond of cases) {
      fetchMock.mockReset();
      fetchMock.mockImplementation(respond);
      const err = await make()
        .createClientToken(config)
        .catch((e) => e);
      expect(err).toMatchObject({ status: 502, code: "AI_PROVIDER_ERROR" });
      expect(err.message).not.toContain("sk-main");
    }
  });
});
