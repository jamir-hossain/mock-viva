import { z } from "zod";
import { ApiError } from "@/lib/errors";
import type { LlmProvider, LlmUsage } from "../types";

// Plain fetch against the Chat Completions API with Structured Outputs (checked against the OpenAI
// docs on 2026-11-08): no SDK, so there is nothing else to install or keep up to date.
const ENDPOINT = "https://api.openai.com/v1/chat/completions";
const TIMEOUT_MS = 60_000;
const DEFAULT_MAX_TOKENS = 8000;
const RETRY_DELAY_MS = 1000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// An error we made up for a request that got no answer (network, timeout) has no status.
class OpenAiRequestError extends Error {
  constructor(
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

const isTransient = (err: OpenAiRequestError) =>
  err.status === undefined || err.status === 429 || err.status >= 500;

const responseSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string().nullable().optional(),
          refusal: z.string().nullable().optional(),
        }),
      }),
    )
    .min(1),
  usage: z
    .object({
      prompt_tokens: z.number().optional(),
      completion_tokens: z.number().optional(),
    })
    .optional(),
});

// `strict` mode needs every property listed in `required` and `additionalProperties: false`
// on every object. Without that the API rejects the schema, so strict is only asked for when it holds.
export function isStrictCompatible(node: unknown): boolean {
  if (Array.isArray(node)) return node.every(isStrictCompatible);
  if (typeof node !== "object" || node === null) return true;
  const obj = node as Record<string, unknown>;
  if (obj.type === "object" || obj.properties) {
    const properties = Object.keys((obj.properties as object) ?? {});
    const required = new Set((obj.required as string[] | undefined) ?? []);
    if (obj.additionalProperties !== false) return false;
    if (!properties.every((p) => required.has(p))) return false;
  }
  return Object.values(obj).every(isStrictCompatible);
}

export function createOpenAiProvider(config: {
  apiKey: string;
  model: string;
  // Only for tests.
  fetchImpl?: typeof fetch;
}): LlmProvider {
  const doFetch = config.fetchImpl ?? fetch;

  async function request(body: unknown) {
    let res: Response;
    try {
      res = await doFetch(ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      throw new OpenAiRequestError((err as Error).message);
    }
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new OpenAiRequestError(detail.slice(0, 300), res.status);
    }
    return responseSchema.parse(await res.json());
  }

  return {
    name: "openai",
    model: config.model,

    async generateJson({
      system,
      prompt,
      schema,
      maxTokens = DEFAULT_MAX_TOKENS,
    }) {
      const jsonSchema = { ...z.toJSONSchema(schema) } as Record<
        string,
        unknown
      >;
      delete jsonSchema.$schema;
      const usage: LlmUsage = { inputTokens: 0, outputTokens: 0 };

      const body = {
        model: config.model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: prompt },
        ],
        // The current parameter name; the older `max_tokens` is refused by newer models.
        max_completion_tokens: maxTokens,
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "result",
            strict: isStrictCompatible(jsonSchema),
            schema: jsonSchema,
          },
        },
      };

      for (let attempt = 1; attempt <= 2; attempt++) {
        let response;
        try {
          response = await request(body);
        } catch (err) {
          // Provider messages can contain request details, so they stay in the server log.
          console.error(
            "[llm] openai request failed:",
            (err as Error).message?.slice(0, 300),
          );
          const transient =
            err instanceof OpenAiRequestError ? isTransient(err) : false;
          // A wrong key or model (4xx) will not get better, so only transient problems are retried.
          if (attempt < 2 && transient) {
            await sleep(RETRY_DELAY_MS);
            continue;
          }
          throw new ApiError(
            502,
            "AI_PROVIDER_ERROR",
            "The AI service failed. Try again.",
          );
        }

        // Reasoning tokens are included in completion_tokens, which is what is billed as output.
        usage.inputTokens += response.usage?.prompt_tokens ?? 0;
        usage.outputTokens += response.usage?.completion_tokens ?? 0;

        const message = response.choices[0].message;
        // A refusal is not JSON in our schema; asking again with the same prompt will not change it.
        if (message.refusal) break;

        let parsed: unknown;
        try {
          parsed = JSON.parse(message.content ?? "");
        } catch {
          continue; // not JSON: try once more
        }

        // Validate ourselves: AI output is never trusted (hard rule 3).
        const checked = schema.safeParse(parsed);
        if (checked.success) {
          // Token usage only, never prompt or material text (privacy).
          console.info(
            JSON.stringify({
              event: "llm_call",
              provider: "openai",
              model: config.model,
              attempt,
              ...usage,
            }),
          );
          return { data: checked.data, usage };
        }
      }
      throw new ApiError(
        502,
        "AI_PROVIDER_ERROR",
        "The AI service returned an invalid answer. Try again.",
      );
    },
  };
}
