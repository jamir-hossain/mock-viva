import type { QuestionResult } from '@/lib/ai/schemas';

// Average of the questions that were asked, times 10. Calculated here, not by the model, so it
// always matches the per-question scores. Questions that were not asked do not lower the score.
export function calculateOverallScore(
   results: Pick<QuestionResult, 'asked' | 'score'>[],
): number {
   const asked = results.filter((r) => r.asked);

   if (asked.length === 0) return 0;
   const average = asked.reduce((sum, r) => sum + r.score, 0) / asked.length;

   return Math.round(average * 10);
}
