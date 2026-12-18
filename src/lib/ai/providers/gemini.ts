import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { ApiError } from '@/lib/errors';
import type { LlmProvider, LlmUsage } from '../types';

const TIMEOUT_MS = 60_000;
const DEFAULT_MAX_TOKENS = 8000;
const RETRY_DELAY_MS = 1000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// No HTTP status means the request never got an answer (for example "fetch failed").
function isTransient(err: unknown): boolean {
   const status = (err as { status?: number }).status;

   return status === undefined || status === 429 || status >= 500;
}

export function createGeminiProvider(config: {
   apiKey: string;
   model: string;
}): LlmProvider {
   const client = new GoogleGenAI({
      apiKey: config.apiKey,
      httpOptions: { timeout: TIMEOUT_MS },
   });

   return {
      name: 'gemini',
      model: config.model,

      async generateJson({
         system,
         prompt,
         schema,
         maxTokens = DEFAULT_MAX_TOKENS,
      }) {
         // Gemini takes a plain JSON Schema; the `$schema` marker is not one of its supported fields.
         const jsonSchema = { ...z.toJSONSchema(schema) } as Record<
            string,
            unknown
         >;
         delete jsonSchema.$schema;
         const usage: LlmUsage = { inputTokens: 0, outputTokens: 0 };

         for (let attempt = 1; attempt <= 2; attempt++) {
            let response;
            try {
               response = await client.models.generateContent({
                  model: config.model,
                  contents: prompt,
                  config: {
                     systemInstruction: system,
                     responseMimeType: 'application/json',
                     responseJsonSchema: jsonSchema,
                     maxOutputTokens: maxTokens,
                  },
               });
            } catch (err) {
               // Provider messages can contain request details, so they stay in the server log.
               console.error(
                  '[llm] gemini request failed:',
                  (err as Error).message?.slice(0, 300),
               );
               // One more try for problems that usually pass (a dropped connection, rate limit, server
               // error). A wrong key or model (4xx) will not get better, so it fails at once.
               if (attempt < 2 && isTransient(err)) {
                  await sleep(RETRY_DELAY_MS);
                  continue;
               }

               throw new ApiError(
                  502,
                  'AI_PROVIDER_ERROR',
                  'The AI service failed. Try again.',
               );
            }

            const meta = response.usageMetadata;
            usage.inputTokens += meta?.promptTokenCount ?? 0;
            // Thinking tokens are billed as output, so they are counted with it.
            usage.outputTokens +=
               (meta?.candidatesTokenCount ?? 0) +
               (meta?.thoughtsTokenCount ?? 0);

            let parsed: unknown;
            try {
               parsed = JSON.parse(response.text ?? '');
            } catch {
               continue; // not JSON: try once more
            }

            // Validate ourselves: AI output is never trusted (hard rule 3).
            const checked = schema.safeParse(parsed);

            if (checked.success) {
               // Token usage only, never prompt or material text (privacy).
               console.info(
                  JSON.stringify({
                     event: 'llm_call',
                     provider: 'gemini',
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
            'AI_PROVIDER_ERROR',
            'The AI service returned an invalid answer. Try again.',
         );
      },
   };
}
