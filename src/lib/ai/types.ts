import type { z } from 'zod';

export type LlmProviderName = 'claude' | 'openai' | 'gemini' | 'openrouter';

export interface LlmUsage {
   inputTokens: number;
   outputTokens: number;
}

export interface LlmProvider {
   name: LlmProviderName;
   model: string;
   // Returns JSON that matches the Zod schema; retries once if it doesn't.
   generateJson<T>(args: {
      system: string;
      prompt: string;
      schema: z.ZodType<T>;
      maxTokens?: number;
   }): Promise<{ data: T; usage: LlmUsage }>;
}
