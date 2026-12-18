import { evaluateSession } from './evaluate-session';

// One after another, so a burst of finished calls does not hit the AI provider's rate limit at once.
export async function runEvaluations(sessionIds: string[]): Promise<void> {
   for (const id of sessionIds) await evaluateSession(id);
}
