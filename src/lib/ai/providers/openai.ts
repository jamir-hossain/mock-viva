import type { LlmProvider } from '../types';
import {
   createChatCompletionsProvider,
   isStrictCompatible,
} from './chat-completions';

export { isStrictCompatible };

export function createOpenAiProvider(config: {
   apiKey: string;
   model: string;
   // Only for tests.
   fetchImpl?: typeof fetch;
}): LlmProvider {
   return createChatCompletionsProvider({
      ...config,
      name: 'openai',
      endpoint: 'https://api.openai.com/v1/chat/completions',
      maxTokensField: 'max_completion_tokens',
   });
}
