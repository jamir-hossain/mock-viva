import type { SessionStatus } from '@/lib/constants';
import { ApiError } from '@/lib/errors';

// The only allowed changes (docs/dev-plan/02-data-model.md). Everything else is rejected.
const TRANSITIONS: Record<SessionStatus, readonly SessionStatus[]> = {
   planning: ['ready', 'failed'],
   ready: ['live', 'cancelled'],
   live: ['evaluating'],
   evaluating: ['completed', 'failed'],
   // Only a session that was evaluated can be retried; the retry route also checks `endedAt`,
   // because a session that failed during planning has no transcript to evaluate.
   failed: ['evaluating'],
   completed: [],
   cancelled: [],
};

export const canTransition = (from: SessionStatus, to: SessionStatus) =>
   TRANSITIONS[from].includes(to);

export function assertTransition(from: SessionStatus, to: SessionStatus): void {
   if (canTransition(from, to)) return;

   throw new ApiError(
      409,
      'INVALID_STATUS',
      `A ${from} session cannot become ${to}`,
   );
}
