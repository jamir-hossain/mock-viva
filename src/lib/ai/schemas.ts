import { z } from "zod";
import { difficultySchema } from "@/lib/validation/shared";

export const planQuestionSchema = z.object({
  id: z.string(),
  topic: z.string(),
  question: z.string(),
  difficulty: difficultySchema,
  // 2-5 key points; these are effectively the answers and never go to the browser.
  expectedPoints: z.array(z.string()).min(2).max(5),
  sourceSection: z.string(),
});

export const planOutputSchema = z.object({
  questions: z.array(planQuestionSchema).min(1),
});
export type PlanOutput = z.infer<typeof planOutputSchema>;
