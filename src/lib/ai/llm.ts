import { parseLlmEnv } from '@/lib/env';
import { createClaudeProvider } from './providers/claude';
import { createGeminiProvider } from './providers/gemini';
import { createOpenAiProvider } from './providers/openai';
import { createOpenRouterProvider } from './providers/openrouter';
import type { LlmProvider } from './types';

let cached: LlmProvider | undefined;

// The only way the rest of the app reaches a text AI model (see CLAUDE.md).
export function getLlm(): LlmProvider {
   if (cached) return cached;

   const env = parseLlmEnv(process.env);
   const config = { apiKey: env.LLM_API_KEY, model: env.LLM_MODEL };

   switch (env.LLM_PROVIDER) {
      case 'claude':
         return (cached = createClaudeProvider(config));
      case 'gemini':
         return (cached = createGeminiProvider(config));
      case 'openai':
         return (cached = createOpenAiProvider(config));
      case 'openrouter':
         return (cached = createOpenRouterProvider(config));
      default:
         throw new Error(
            `LLM_PROVIDER "${env.LLM_PROVIDER}" is not supported.`,
         );
   }
}

export function resetLlmForTests() {
   cached = undefined;
}
