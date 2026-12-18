import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const parse = vi.hoisted(() => vi.fn());
vi.mock("@anthropic-ai/sdk", () => {
  class APIError extends Error {}
  class Anthropic {
    static APIError = APIError;
    messages = { parse };
  }

  return { default: Anthropic };
});
vi.mock("@anthropic-ai/sdk/helpers/zod", () => ({
  zodOutputFormat: (s: unknown) => ({ s }),
}));

import Anthropic from "@anthropic-ai/sdk";
import { createClaudeProvider } from "@/lib/ai/providers/claude";

const schema = z.object({ n: z.number() });
const usage = { input_tokens: 10, output_tokens: 5 };
const ok = (parsed: unknown) => ({
  parsed_output: parsed,
  usage,
  stop_reason: "end_turn",
});
const args = { system: "s", prompt: "p", schema };
const provider = () =>
  createClaudeProvider({ apiKey: "k", model: "test-model" });

beforeEach(() => {
  parse.mockReset();
  vi.spyOn(console, "info").mockImplementation(() => {});
});

describe("claude provider", () => {
  it("returns validated data and usage, using the configured model", async () => {
    parse.mockResolvedValue(ok({ n: 1 }));
    const out = await provider().generateJson(args);
    expect(out).toEqual({
      data: { n: 1 },
      usage: { inputTokens: 10, outputTokens: 5 },
    });
    expect(parse.mock.calls[0][0].model).toBe("test-model");
  });

  it("retries once when the output fails validation, summing usage", async () => {
    parse
      .mockResolvedValueOnce(ok({ n: "bad" }))
      .mockResolvedValueOnce(ok({ n: 2 }));
    const out = await provider().generateJson(args);
    expect(out.data).toEqual({ n: 2 });
    expect(out.usage.inputTokens).toBe(20);
    expect(parse).toHaveBeenCalledTimes(2);
  });

  it("gives a 502 AI_PROVIDER_ERROR after two invalid answers", async () => {
    parse.mockResolvedValue(ok(null));
    await expect(provider().generateJson(args)).rejects.toMatchObject({
      status: 502,
      code: "AI_PROVIDER_ERROR",
    });
    expect(parse).toHaveBeenCalledTimes(2);
  });

  it("maps API errors to 502 without retrying", async () => {
    parse.mockRejectedValue(
      new (Anthropic.APIError as unknown as new (m: string) => Error)("boom"),
    );
    await expect(provider().generateJson(args)).rejects.toMatchObject({
      status: 502,
    });
    expect(parse).toHaveBeenCalledTimes(1);
  });

  it("retries when the SDK cannot parse the JSON", async () => {
    parse
      .mockRejectedValueOnce(new SyntaxError("bad json"))
      .mockResolvedValueOnce(ok({ n: 3 }));
    expect((await provider().generateJson(args)).data).toEqual({ n: 3 });
  });

  it("maps a refusal to 502", async () => {
    parse.mockResolvedValue({
      parsed_output: null,
      usage,
      stop_reason: "refusal",
    });
    await expect(provider().generateJson(args)).rejects.toMatchObject({
      status: 502,
    });
  });

  it("logs token counts but never the prompt", async () => {
    parse.mockResolvedValue(ok({ n: 1 }));
    await provider().generateJson({ ...args, prompt: "SECRET MATERIAL" });
    const logged = (console.info as unknown as { mock: { calls: string[][] } })
      .mock.calls[0][0];
    expect(logged).toContain('"inputTokens":10');
    expect(logged).not.toContain("SECRET MATERIAL");
  });
});
