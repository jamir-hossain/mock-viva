import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { ApiError } from '@/lib/errors';
import type { LlmProvider, LlmUsage } from '../types';

const TIMEOUT_MS = 60_000;
const DEFAULT_MAX_TOKENS = 8000;

export function createClaudeProvider(config: {
   apiKey: string;
   model: string;
}): LlmProvider {
   // maxRetries covers 429/5xx/network errors; the loop below covers invalid JSON.
   const client = new Anthropic({
      apiKey: config.apiKey,
      timeout: TIMEOUT_MS,
      maxRetries: 1,
   });

   return {
      name: 'claude',
      model: config.model,

      async generateJson({
         system,
         prompt,
         schema,
         maxTokens = DEFAULT_MAX_TOKENS,
      }) {
         const usage: LlmUsage = { inputTokens: 0, outputTokens: 0 };

         for (let attempt = 1; attempt <= 2; attempt++) {
            let response;
            try {
               response = await client.messages.parse({
                  model: config.model,
                  max_tokens: maxTokens,
                  system,
                  messages: [{ role: 'user', content: prompt }],
                  output_config: { format: zodOutputFormat(schema) },
               });
            } catch (err) {
               if (err instanceof Anthropic.APIError) {
                  throw new ApiError(
                     502,
                     'AI_PROVIDER_ERROR',
                     'The AI service failed. Try again.',
                  );
               }
               if (attempt === 2) throw invalidOutput();
               continue; // the SDK could not parse the output as JSON
            }

            usage.inputTokens += response.usage.input_tokens;
            usage.outputTokens += response.usage.output_tokens;

            if (response.stop_reason === 'refusal') {
               throw new ApiError(
                  502,
                  'AI_PROVIDER_ERROR',
                  'The AI service declined this request.',
               );
            }

            // Validate again ourselves: AI output is never trusted (hard rule 3).
            const checked = schema.safeParse(response.parsed_output);

            if (checked.success) {
               // Token usage only, never prompt or material text (privacy).
               console.info(
                  JSON.stringify({
                     event: 'llm_call',
                     provider: 'claude',
                     model: config.model,
                     attempt,
                     ...usage,
                  }),
               );

               return { data: checked.data, usage };
            }
         }

         throw invalidOutput();
      },
   };
}

const invalidOutput = () =>
   new ApiError(
      502,
      'AI_PROVIDER_ERROR',
      'The AI service returned an invalid answer. Try again.',
   );
