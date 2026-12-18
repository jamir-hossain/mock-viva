import type { SessionDoc } from '@/models/session';

type SessionLike = SessionDoc & {
   _id: { toString(): string };
   createdAt: Date;
};

// Never includes the plan: its expectedPoints are effectively the answers (CLAUDE.md rule 5).
export const toSessionDto = (
   s: SessionLike,
   extra: {
      questionCount: number | null;
      materials: { id: string; title: string | null; deleted: boolean }[];
   },
) => ({
   id: s._id.toString(),
   mode: s.mode,
   language: s.language,
   persona: s.persona,
   durationSec: s.durationSec,
   recordingConsent: s.recordingConsent,
   status: s.status,
   startedAt: s.startedAt ?? null,
   expiresAt: s.expiresAt ?? null,
   endedAt: s.endedAt ?? null,
   endReason: s.endReason ?? null,
   secondsUsed: s.secondsUsed ?? null,
   errorMessage: s.errorMessage ?? null,
   createdAt: s.createdAt,
   ...extra,
});

type SessionSummaryLike = Pick<
   SessionDoc,
   'mode' | 'language' | 'durationSec' | 'status'
> & {
   _id: { toString(): string };
   createdAt: Date;
};

export const toSessionSummaryDto = (
   s: SessionSummaryLike,
   overallScore: number | null,
) => ({
   id: s._id.toString(),
   mode: s.mode,
   language: s.language,
   durationSec: s.durationSec,
   status: s.status,
   overallScore,
   createdAt: s.createdAt,
});
