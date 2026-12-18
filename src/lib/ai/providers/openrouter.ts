import type { LlmProvider } from '../types';
import { createChatCompletionsProvider } from './chat-completions';

export function createOpenRouterProvider(config: {
   apiKey: string;
   // The OpenRouter model id, for example "vendor/model-name". Read from LLM_MODEL, never built in.
   model: string;
   // Only for tests.
   fetchImpl?: typeof fetch;
}): LlmProvider {
   return createChatCompletionsProvider({
      ...config,
      name: 'openrouter',
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
      maxTokensField: 'max_tokens',
      // Without this OpenRouter may route to a provider that silently ignores the JSON schema.
      extraBody: { provider: { require_parameters: true } },
   });
}
