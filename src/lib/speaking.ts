// Speaking metrics (proposal 3.3, "Speaking Metrics"): pace, filler words and long pauses, worked out
// from the transcript and its timing. Pure functions, no database, so the page and the server share them.

export type SpeakingMetrics = {
   // null when there was too little speech to measure a pace.
   wordsPerMinute: number | null;
   fillerWordCount: number;
   // null when the transcript has no usable timing, so a pause count would be a guess.
   longPauseCount: number | null;
};

export type TimedTurn = {
   speaker: 'examiner' | 'student';
   text: string;
   startedAtMs: number;
   endedAtMs: number;
};

const WORD = /[\p{L}\p{M}\p{N}'’]+/gu;
export const countWords = (text: string) => text.match(WORD)?.length ?? 0;

// Fillers a student typically says. "like" only counts between commas, because "I like databases"
// is not a filler. The Bangla list is short on purpose: these are the common ones.
const FILLER_WORDS = new Set([
   'um',
   'umm',
   'uh',
   'uhh',
   'er',
   'erm',
   'hmm',
   'mm',
   'উম',
   'আমম',
   'ইয়ে',
   'মানে',
]);
const FILLER_PHRASES = [
   /\byou know\b/gi,
   /\bi mean\b/gi,
   /,\s*like\b|\blike\s*,/gi,
];

export function countFillers(text: string): number {
   const words = (text.toLowerCase().match(WORD) ?? []).filter((w) =>
      FILLER_WORDS.has(w),
   ).length;
   const phrases = FILLER_PHRASES.reduce(
      (n, re) => n + (text.match(re)?.length ?? 0),
      0,
   );

   return words + phrases;
}

// A silence longer than this before an answer counts as a long pause.
export const LONG_PAUSE_MS = 4000;
// Examiner audio keeps playing after its last transcript piece arrived (the voice API sends audio
// faster than real time), so its end is estimated from its length: about 2.5 words a second.
export const EXAMINER_WORDS_PER_SECOND = 2.5;
// Below this much speech a pace is just noise.
const MIN_SPEECH_MS = 5000;
const MIN_WORDS = 10;
// Faster than this is a timing artifact, not speech (transcript pieces that arrived in one burst).
const MAX_PLAUSIBLE_WPM = 300;
// A student turn spanning less than this has no real duration.
const MIN_TURN_SPAN_MS = 500;

export function calculateSpeakingMetrics(
   turns: TimedTurn[],
): SpeakingMetrics | null {
   const student = turns.filter((t) => t.speaker === 'student');

   if (student.length === 0) return null;

   // Some transcripts only know when text arrived, so every student turn has the same start and end.
   // Pace and pauses cannot be measured from that: they would be wrong, not just rough.
   const hasTiming = student.some(
      (t) => t.endedAtMs - t.startedAtMs >= MIN_TURN_SPAN_MS,
   );
   const words = student.reduce((n, t) => n + countWords(t.text), 0);
   const speechMs = student.reduce(
      (n, t) => n + Math.max(0, t.endedAtMs - t.startedAtMs),
      0,
   );
   const wpm = words / (speechMs / 60_000);
   const wordsPerMinute =
      hasTiming &&
      speechMs >= MIN_SPEECH_MS &&
      words >= MIN_WORDS &&
      wpm <= MAX_PLAUSIBLE_WPM
         ? Math.round(wpm)
         : null;

   let longPauseCount = 0;
   turns.forEach((turn, i) => {
      const previous = turns[i - 1];

      if (turn.speaker !== 'student' || previous?.speaker !== 'examiner')
         return;
      const spokenMs =
         (countWords(previous.text) / EXAMINER_WORDS_PER_SECOND) * 1000;
      const examinerEnd = Math.max(
         previous.endedAtMs,
         previous.startedAtMs + spokenMs,
      );

      if (turn.startedAtMs - examinerEnd > LONG_PAUSE_MS) longPauseCount++;
   });

   return {
      wordsPerMinute,
      fillerWordCount: student.reduce((n, t) => n + countFillers(t.text), 0),
      longPauseCount: hasTiming ? longPauseCount : null,
   };
}

export type Tip = { label: string; value: string; tip: string };

// Plain-language indicators with one tip each (a good pace for speaking is about 110 to 160 words a minute).
export function speakingTips(m: SpeakingMetrics): Tip[] {
   // No pause count means the transcript had no timing at all; that is a different reason from too
   // little speech, and the tip must not blame the student for it.
   const noTiming = m.longPauseCount === null;
   const pace: Tip =
      m.wordsPerMinute === null
         ? noTiming
            ? {
                 label: 'Pace',
                 value: 'Not measured',
                 tip: 'This session has no timing for your answers, so your pace could not be worked out.',
              }
            : {
                 label: 'Pace',
                 value: 'Not enough speech',
                 tip: 'Answer in full sentences so your pace can be measured.',
              }
         : m.wordsPerMinute < 100
           ? {
                label: 'Pace',
                value: `${m.wordsPerMinute} words/min`,
                tip: 'A little slow. Try to keep your answers flowing; a clear pace is about 110 to 160 words a minute.',
             }
           : m.wordsPerMinute > 170
             ? {
                  label: 'Pace',
                  value: `${m.wordsPerMinute} words/min`,
                  tip: 'Fast. Slow down a little and pause between ideas so the listener can follow.',
               }
             : {
                  label: 'Pace',
                  value: `${m.wordsPerMinute} words/min`,
                  tip: 'A comfortable pace. Keep it up.',
               };

   const fillers: Tip = {
      label: 'Filler words',
      value: String(m.fillerWordCount),
      tip:
         m.fillerWordCount === 0
            ? 'No fillers found. Nice and clean.'
            : m.fillerWordCount <= 5
              ? 'A few fillers. A short silent pause works better than "um".'
              : 'Many fillers. Practice replacing them with a quiet pause while you think.',
   };

   const pauses: Tip =
      m.longPauseCount === null
         ? {
              label: 'Long pauses',
              value: 'Not measured',
              tip: 'This session has no timing for your answers, so pauses could not be counted.',
           }
         : {
              label: 'Long pauses',
              value: String(m.longPauseCount),
              tip:
                 m.longPauseCount === 0
                    ? 'You answered promptly.'
                    : 'You waited a while before some answers. It is fine to say "let me think" instead of staying silent.',
           };

   return [pace, fillers, pauses];
}
