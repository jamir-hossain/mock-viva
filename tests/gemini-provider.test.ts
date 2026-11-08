import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const generateContent = vi.hoisted(() => vi.fn());
const ctor = vi.hoisted(() => vi.fn());
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContent };
    constructor(opts: unknown) {
      ctor(opts);
    }
  },
}));

import { createGeminiProvider } from "@/lib/ai/providers/gemini";

const schema = z.object({
  n: z.number().min(0).max(10),
  items: z.array(z.string()).min(1),
});
const usageMetadata = {
  promptTokenCount: 10,
  candidatesTokenCount: 5,
  thoughtsTokenCount: 20,
};
const ok = (obj: unknown) => ({ text: JSON.stringify(obj), usageMetadata });
const args = { system: "SYS", prompt: "PROMPT", schema };
const provider = () =>
  createGeminiProvider({ apiKey: "k", model: "test-model" });

beforeEach(() => {
  generateContent.mockReset();
  ctor.mockReset();
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("gemini text provider", () => {
  it("asks for JSON that matches the schema, with the model and instructions from our side", async () => {
    generateContent.mockResolvedValue(ok({ n: 3, items: ["a"] }));
    await provider().generateJson(args);
    const call = generateContent.mock.calls[0][0];
    expect(call.model).toBe("test-model");
    expect(call.contents).toBe("PROMPT");
    expect(call.config.systemInstruction).toBe("SYS");
    expect(call.config.responseMimeType).toBe("application/json");
    // Bounds from the Zod schema are passed along, and the unsupported `$schema` marker is removed.
    expect(call.config.responseJsonSchema).toMatchObject({
      type: "object",
      properties: {
        n: { type: "number", minimum: 0, maximum: 10 },
        items: { type: "array", minItems: 1 },
      },
    });
    expect(call.config.responseJsonSchema).not.toHaveProperty("$schema");
  });

  it("returns validated data and counts thinking tokens as output", async () => {
    generateContent.mockResolvedValue(ok({ n: 3, items: ["a"] }));
    const out = await provider().generateJson(args);
    expect(out.data).toEqual({ n: 3, items: ["a"] });
    expect(out.usage).toEqual({ inputTokens: 10, outputTokens: 25 });
  });

  it("retries once when the answer is not JSON or fails validation, summing usage", async () => {
    generateContent
      .mockResolvedValueOnce({ text: "not json", usageMetadata })
      .mockResolvedValueOnce(ok({ n: 99, items: [] })) // valid JSON, wrong shape
      .mockResolvedValueOnce(ok({ n: 1, items: ["x"] }));
    // Two attempts only: the second answer is wrong, so this ends in an error.
    await expect(provider().generateJson(args)).rejects.toMatchObject({
      status: 502,
      code: "AI_PROVIDER_ERROR",
    });
    expect(generateContent).toHaveBeenCalledTimes(2);

    generateContent.mockReset();
    generateContent
      .mockResolvedValueOnce({ text: "not json", usageMetadata })
      .mockResolvedValueOnce(ok({ n: 1, items: ["x"] }));
    const out = await provider().generateJson(args);
    expect(out.data.n).toBe(1);
    expect(out.usage.inputTokens).toBe(20);
  });

  it("maps provider errors to 502 without retrying and without leaking the provider message", async () => {
    generateContent.mockRejectedValue(
      new Error("models/x not found, key AIza-secret-123"),
    );
    await expect(provider().generateJson(args)).rejects.toMatchObject({
      status: 502,
      code: "AI_PROVIDER_ERROR",
      message: expect.not.stringContaining("AIza"),
    });
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it("handles an empty response", async () => {
    generateContent.mockResolvedValue({ text: undefined, usageMetadata });
    await expect(provider().generateJson(args)).rejects.toMatchObject({
      status: 502,
    });
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it("logs token counts but never the prompt", async () => {
    generateContent.mockResolvedValue(ok({ n: 1, items: ["x"] }));
    await provider().generateJson({ ...args, prompt: "SECRET MATERIAL" });
    const logged = (console.info as unknown as { mock: { calls: string[][] } })
      .mock.calls[0][0];
    expect(logged).toContain('"provider":"gemini"');
    expect(logged).toContain('"outputTokens":25');
    expect(logged).not.toContain("SECRET MATERIAL");
  });
});
