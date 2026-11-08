import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  createOpenAiProvider,
  isStrictCompatible,
} from "@/lib/ai/providers/openai";

const schema = z.object({
  n: z.number().min(0).max(10),
  items: z.array(z.string()).min(1),
});
const args = { system: "SYS", prompt: "PROMPT", schema };

const reply = (
  message: object,
  usage = { prompt_tokens: 10, completion_tokens: 5 },
) =>
  new Response(JSON.stringify({ choices: [{ message }], usage }), {
    status: 200,
  });
const okJson = (obj: unknown) => reply({ content: JSON.stringify(obj) });
const fail = (status: number, body = "{}") => new Response(body, { status });

const fetchMock = vi.fn<typeof fetch>();
const provider = () =>
  createOpenAiProvider({
    apiKey: "sk-test",
    model: "test-model",
    fetchImpl: fetchMock,
  });

beforeEach(() => {
  fetchMock.mockReset();
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.useRealTimers();
});

describe("openai text provider", () => {
  it("sends the model, instructions and a strict JSON schema; the key only in the header", async () => {
    fetchMock.mockResolvedValue(okJson({ n: 3, items: ["a"] }));
    const out = await provider().generateJson({ ...args, maxTokens: 123 });
    expect(out.data).toEqual({ n: 3, items: ["a"] });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.openai.com/v1/chat/completions");
    expect((init!.headers as Record<string, string>).Authorization).toBe(
      "Bearer sk-test",
    );
    const body = JSON.parse(init!.body as string);
    expect(JSON.stringify(body)).not.toContain("sk-test");
    expect(body).toMatchObject({
      model: "test-model",
      max_completion_tokens: 123,
      messages: [
        { role: "system", content: "SYS" },
        { role: "user", content: "PROMPT" },
      ],
      response_format: {
        type: "json_schema",
        json_schema: { strict: true, schema: { type: "object" } },
      },
    });
    expect(body.response_format.json_schema.schema.$schema).toBeUndefined();
  });

  it("reports token usage", async () => {
    fetchMock.mockResolvedValue(okJson({ n: 1, items: ["a"] }));
    expect((await provider().generateJson(args)).usage).toEqual({
      inputTokens: 10,
      outputTokens: 5,
    });
  });

  it("asks again once when the answer is not JSON or breaks the schema, and adds up the tokens", async () => {
    fetchMock
      .mockResolvedValueOnce(reply({ content: "not json" }))
      .mockResolvedValueOnce(okJson({ n: 99, items: ["a"] })) // n above the maximum
      .mockResolvedValueOnce(okJson({ n: 2, items: ["a"] }));
    // two attempts only: the second answer is invalid, so this fails
    await expect(provider().generateJson(args)).rejects.toMatchObject({
      status: 502,
      code: "AI_PROVIDER_ERROR",
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    fetchMock.mockReset();
    fetchMock
      .mockResolvedValueOnce(reply({ content: "not json" }))
      .mockResolvedValueOnce(okJson({ n: 2, items: ["a"] }));
    const out = await provider().generateJson(args);
    expect(out.data.n).toBe(2);
    expect(out.usage).toEqual({ inputTokens: 20, outputTokens: 10 });
  });

  it("does not ask again after a refusal", async () => {
    fetchMock.mockResolvedValue(
      reply({ content: null, refusal: "I can't help" }),
    );
    await expect(provider().generateJson(args)).rejects.toMatchObject({
      status: 502,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries once on a network error, 429 or 5xx", async () => {
    vi.useFakeTimers();
    for (const first of [
      () => Promise.reject(new TypeError("fetch failed")),
      () => Promise.resolve(fail(429)),
      () => Promise.resolve(fail(503)),
    ]) {
      fetchMock.mockReset();
      fetchMock
        .mockImplementationOnce(first)
        .mockResolvedValueOnce(okJson({ n: 1, items: ["a"] }));
      const result = provider().generateJson(args);
      await vi.advanceTimersByTimeAsync(1500);
      expect((await result).data.n).toBe(1);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    }
  });

  it("fails at once on a wrong key or model (4xx) and keeps the provider's message out of the error", async () => {
    fetchMock.mockResolvedValue(
      fail(401, '{"error":{"message":"Incorrect API key sk-test"}}'),
    );
    const err = await provider()
      .generateJson(args)
      .catch((e) => e);
    expect(err).toMatchObject({ status: 502, code: "AI_PROVIDER_ERROR" });
    expect(err.message).not.toContain("sk-test");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("fails when the response has no choices", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ choices: [] })));
    await expect(provider().generateJson(args)).rejects.toMatchObject({
      status: 502,
    });
  });
});

describe("isStrictCompatible", () => {
  it("accepts schemas where every property is required and objects are closed", () => {
    expect(isStrictCompatible(z.toJSONSchema(schema))).toBe(true);
  });
  it("rejects optional properties, which strict mode would refuse", () => {
    const optional = z.object({ a: z.string(), b: z.string().optional() });
    expect(isStrictCompatible(z.toJSONSchema(optional))).toBe(false);
  });
});
