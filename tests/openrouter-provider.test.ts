import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createOpenRouterProvider } from "@/lib/ai/providers/openrouter";

const schema = z.object({ n: z.number(), items: z.array(z.string()) });
const args = { system: "SYS", prompt: "PROMPT", schema };

const reply = (choice: object, usage?: object) =>
  new Response(
    JSON.stringify({
      choices: [choice],
      usage: usage ?? { prompt_tokens: 7, completion_tokens: 3 },
    }),
  );
const okJson = (obj: unknown) =>
  reply({ message: { content: JSON.stringify(obj) }, finish_reason: "stop" });

const fetchMock = vi.fn<typeof fetch>();
const provider = () =>
  createOpenRouterProvider({
    apiKey: "or-key",
    model: "vendor/some-model",
    fetchImpl: fetchMock,
  });

beforeEach(() => {
  fetchMock.mockReset();
  vi.useRealTimers();
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("openrouter text provider", () => {
  it("posts to OpenRouter with the model, a JSON schema and routing that requires schema support", async () => {
    fetchMock.mockResolvedValue(okJson({ n: 1, items: ["a"] }));
    const out = await provider().generateJson({ ...args, maxTokens: 321 });
    expect(out.data).toEqual({ n: 1, items: ["a"] });
    expect(provider().name).toBe("openrouter");

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect((init!.headers as Record<string, string>).Authorization).toBe(
      "Bearer or-key",
    );
    const body = JSON.parse(init!.body as string);
    expect(JSON.stringify(body)).not.toContain("or-key");
    expect(body).toMatchObject({
      model: "vendor/some-model",
      max_tokens: 321,
      provider: { require_parameters: true },
      messages: [
        { role: "system", content: "SYS" },
        { role: "user", content: "PROMPT" },
      ],
      response_format: {
        type: "json_schema",
        json_schema: { strict: true, schema: { type: "object" } },
      },
    });
    // OpenAI's parameter name must not leak into OpenRouter requests.
    expect(body.max_completion_tokens).toBeUndefined();
  });

  it("reports token usage", async () => {
    fetchMock.mockResolvedValue(okJson({ n: 1, items: [] }));
    expect((await provider().generateJson(args)).usage).toEqual({
      inputTokens: 7,
      outputTokens: 3,
    });
  });

  it("treats a provider error inside a 200 answer as transient and tries once more", async () => {
    vi.useFakeTimers();
    fetchMock
      .mockResolvedValueOnce(
        reply({
          message: { content: "partial" },
          finish_reason: "error",
          error: { code: 502, message: "Provider disconnected" },
        }),
      )
      .mockResolvedValueOnce(okJson({ n: 2, items: ["a"] }));
    const result = provider().generateJson(args);
    await vi.advanceTimersByTimeAsync(1500);
    expect((await result).data.n).toBe(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("handles a 200 with only an error object (no provider could serve it)", async () => {
    vi.useFakeTimers();
    const noProvider = () =>
      new Response(
        JSON.stringify({
          error: {
            code: 404,
            message: "No endpoints found that support response_format",
          },
        }),
      );
    fetchMock.mockImplementation(async () => noProvider());
    const result = provider()
      .generateJson(args)
      .catch((e) => e);
    await vi.advanceTimersByTimeAsync(1500);
    // 404 is not transient, so it fails at once with a clear error and no retry.
    expect(await result).toMatchObject({
      status: 502,
      code: "AI_PROVIDER_ERROR",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries 429 and 5xx once, fails at once on 401, and never leaks the provider's message", async () => {
    vi.useFakeTimers();
    fetchMock
      .mockResolvedValueOnce(new Response("{}", { status: 429 }))
      .mockResolvedValueOnce(okJson({ n: 3, items: [] }));
    const result = provider().generateJson(args);
    await vi.advanceTimersByTimeAsync(1500);
    expect((await result).data.n).toBe(3);

    fetchMock.mockReset();
    fetchMock.mockResolvedValue(
      new Response('{"error":{"message":"bad key or-key"}}', { status: 401 }),
    );
    const err = await provider()
      .generateJson(args)
      .catch((e) => e);
    expect(err).toMatchObject({ status: 502, code: "AI_PROVIDER_ERROR" });
    expect(err.message).not.toContain("or-key");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("validates the answer with our schema and fails after one more try", async () => {
    fetchMock
      .mockResolvedValueOnce(okJson({ n: "not a number", items: [] }))
      .mockResolvedValueOnce(okJson({ wrong: true }));
    await expect(provider().generateJson(args)).rejects.toMatchObject({
      status: 502,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
