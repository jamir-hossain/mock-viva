import { z } from 'zod';
import { difficultySchema } from '@/lib/validation/shared';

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

export const questionResultSchema = z.object({
   questionId: z.string(),
   asked: z.boolean(),
   score: z.number().min(0).max(10),
   coveredPoints: z.array(z.string()),
   missedPoints: z.array(z.string()),
   feedback: z.string(),
});
export type QuestionResult = z.infer<typeof questionResultSchema>;

// overallScore is deliberately not here: it is calculated in code from the question scores.
export const evaluationOutputSchema = z.object({
   summary: z.string(),
   strengths: z.array(z.string()),
   improvements: z.array(z.string()),
   questionResults: z.array(questionResultSchema),
});
export type EvaluationOutput = z.infer<typeof evaluationOutputSchema>;
