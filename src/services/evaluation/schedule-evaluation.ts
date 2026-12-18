import { after } from 'next/server';
import { runEvaluations } from './run-evaluations';

// Runs evaluation after the response is sent, so the student is not kept waiting
// (docs/dev-plan/03-api-spec.md). Only works inside a request, such as a route handler.
export function scheduleEvaluation(sessionIds: string[]): void {
   if (sessionIds.length === 0) return;
   after(() => runEvaluations(sessionIds));
}
