import { EXAMINER_WORDS_PER_SECOND, countWords } from '@/lib/speaking';
import { voiceRatesFor, type LlmRates, type VoiceRates } from './pricing';

// The cost of one conversation: planning the questions, the live voice, and scoring. Each part is
// worked out when it happens and stored on the session (docs/dev-plan/02-data-model.md), so a later
// price change never rewrites history.

export type CostPart = 'plan' | 'voice' | 'evaluation';

export type SessionCost = {
   planUsd?: number | null;
   voiceUsd?: number | null;
   evaluationUsd?: number | null;
   // The sum of the priced parts.
   totalUsd: number;
   // Parts whose price is not known (a model that is not in the price table and not set in .env).
   unpriced: CostPart[];
};

// Dollars are tiny here (a plan can cost less than a hundredth of a cent), so keep eight decimals.
const round = (usd: number) => Math.round(usd * 100_000_000) / 100_000_000;

export function llmCostUsd(
   rates: LlmRates | null,
   usage: { inputTokens: number; outputTokens: number },
): number | null {
   if (!rates) return null;

   return round(
      (usage.inputTokens / 1_000_000) * rates.inputPerMillionUsd +
         (usage.outputTokens / 1_000_000) * rates.outputPerMillionUsd,
   );
}

// The voice provider charges for the audio it hears (the microphone streams for the whole call) and
// the audio it speaks. The call length is exact; how long the examiner spoke is estimated from the
// words of its turns, at the speaking speed the speaking metrics also assume, and can never be longer
// than the call. An estimate, which the admin pages say.
export function voiceCostUsd(
   rates: VoiceRates | null,
   call: { secondsUsed: number; examinerTexts: string[] },
): number | null {
   if (!rates) return null;
   const callMinutes = call.secondsUsed / 60;
   const words = call.examinerTexts.reduce((n, t) => n + countWords(t), 0);
   const examinerMinutes = Math.min(
      callMinutes,
      words / EXAMINER_WORDS_PER_SECOND / 60,
   );

   return round(
      callMinutes * rates.inputPerMinuteUsd +
         examinerMinutes * rates.outputPerMinuteUsd,
   );
}

const PARTS: [CostPart, 'planUsd' | 'voiceUsd' | 'evaluationUsd'][] = [
   ['plan', 'planUsd'],
   ['voice', 'voiceUsd'],
   ['evaluation', 'evaluationUsd'],
];

// Adds newly worked-out parts to what is already stored. Setting a part again replaces it (never adds
// it twice), so a retried evaluation cannot double count. `null` means "could not be priced".
type StoredParts = {
   planUsd?: number | null;
   voiceUsd?: number | null;
   evaluationUsd?: number | null;
};

export function mergeCost(
   existing: StoredParts | null | undefined,
   update: Partial<Record<CostPart, number | null>>,
): SessionCost {
   const merged: Record<string, number | null | undefined> = {
      planUsd: existing?.planUsd,
      voiceUsd: existing?.voiceUsd,
      evaluationUsd: existing?.evaluationUsd,
   };
   for (const [part, key] of PARTS) {
      if (part in update) merged[key] = update[part];
   }
   const unpriced = PARTS.filter(([, key]) => merged[key] === null).map(
      ([part]) => part,
   );
   const totalUsd = round(
      PARTS.reduce(
         (sum, [, key]) =>
            sum + (typeof merged[key] === 'number' ? merged[key] : 0),
         0,
      ),
   );

   return {
      ...(merged.planUsd !== undefined && { planUsd: merged.planUsd }),
      ...(merged.voiceUsd !== undefined && { voiceUsd: merged.voiceUsd }),
      ...(merged.evaluationUsd !== undefined && {
         evaluationUsd: merged.evaluationUsd,
      }),
      totalUsd,
      unpriced,
   };
}

// The voice cost of a stored session: from its seconds and the provider and model it really used.
// A session that never ran a call has no voice cost.
export function voiceCostForSession(
   session: {
      secondsUsed?: number | null;
      voiceProvider?: string | null;
      voiceModel?: string | null;
   },
   examinerTexts: string[],
): number | null {
   if (!session.secondsUsed) return 0;

   return voiceCostUsd(
      voiceRatesFor(session.voiceProvider, session.voiceModel),
      {
         secondsUsed: session.secondsUsed,
         examinerTexts,
      },
   );
}
