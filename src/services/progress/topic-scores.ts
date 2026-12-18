// Pure helpers for topic progress, kept apart from the database code so they are easy to test.

export type PlannedQuestion = {
   id: string;
   topic: string;
   sourceSection?: string | null;
};
export type QuestionScore = {
   questionId: string;
   asked: boolean;
   score: number;
};

// One data point per topic per session: the average of that topic's asked questions. Topics are
// grouped ignoring case and spacing, because the model words them slightly differently each time.
export function scoresByTopic(
   questions: PlannedQuestion[],
   results: QuestionScore[],
): { topic: string; score: number; sourceSection: string | null }[] {
   const resultById = new Map(results.map((r) => [r.questionId, r]));
   const groups = new Map<
      string,
      { topic: string; scores: number[]; sourceSection: string | null }
   >();
   for (const q of questions) {
      const result = resultById.get(q.id);
      const topic = q.topic.replace(/\s+/g, ' ').trim().slice(0, 200);

      if (!result?.asked || !topic) continue;
      const key = topic.toLowerCase();
      const group = groups.get(key) ?? {
         topic,
         scores: [],
         sourceSection: q.sourceSection ?? null,
      };
      group.scores.push(result.score);
      groups.set(key, group);
   }

   return [...groups.values()].map((g) => ({
      topic: g.topic,
      score: g.scores.reduce((a, b) => a + b, 0) / g.scores.length,
      sourceSection: g.sourceSection,
   }));
}

// The material a topic belongs to: the one that has the section the question came from, otherwise the
// first one (a session usually has only one).
export function materialForSection(
   sourceSection: string | null,
   materials: { id: string; headings: string[] }[],
): string | null {
   if (materials.length === 0) return null;
   const wanted = sourceSection?.trim().toLowerCase();
   const match = wanted
      ? materials.find((m) =>
           m.headings.some((h) => h.trim().toLowerCase() === wanted),
        )
      : undefined;

   return (match ?? materials[0]).id;
}

export const WEAK_BELOW = 6; // a rolling score under 6 out of 10 is weak
export const STALE_DAYS = 14; // not practiced for two weeks counts as fading
export const MAX_REVIEW_TOPICS = 3;

type Progress = { topic: string; rollingScore: number; lastPracticedAt: Date };

// Weakest first, then the longest ago. A fresh topic scoring well is left alone.
export function pickReviewTopics(
   rows: Progress[],
   now = new Date(),
): Progress[] {
   const staleBefore = now.getTime() - STALE_DAYS * 86_400_000;

   return rows
      .filter(
         (r) =>
            r.rollingScore < WEAK_BELOW ||
            r.lastPracticedAt.getTime() < staleBefore,
      )
      .sort(
         (a, b) =>
            a.rollingScore - b.rollingScore ||
            a.lastPracticedAt.getTime() - b.lastPracticedAt.getTime(),
      )
      .slice(0, MAX_REVIEW_TOPICS);
}
