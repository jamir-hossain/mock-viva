// Rows of the owner's AI cost and dispute lists. Dates are ISO strings; format them in the UI.
interface AdminCostRowDto {
   id: string;
   createdAt: string;
   user: { name: string; email: string } | null;
   mode: string;
   language: string;
   status: string;
   minutes: number;
   voice: string | null;
   planUsd: number | null;
   voiceUsd: number | null;
   evaluationUsd: number | null;
   totalUsd: number;
   unpriced: string[];
}

interface AdminCostTotals {
   sessions: number;
   totalUsd: number;
   planUsd: number;
   voiceUsd: number;
   evaluationUsd: number;
   unpricedSessions: number;
   minutes: number;
}

type AdminDisputeStatus = 'open' | 'reviewed';

interface AdminDisputeRowDto {
   id: string;
   status: AdminDisputeStatus;
   createdAt: string;
   sessionId: string;
   questionId: string;
   question: string | null;
   topic: string | null;
   score: number | null;
   feedback: string | null;
   comment: string;
   user: { name: string; email: string } | null;
}
