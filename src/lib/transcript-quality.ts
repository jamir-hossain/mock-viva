// Speech-to-text sometimes turns a cough, a breath or a short "mm" into a word of another language:
// a real Bangla call on 2026-11-08 produced "el", "हे" and "जी, ठीक है।" (Hindi) for sounds like that.
// Such turns are not what the student said, so they are kept out of scoring and speaking metrics and
// shown as "unclear audio". The raw text stays in the database.

// Real short English replies that must not be mistaken for noise.
const SHORT_WORDS = new Set([
   'ok',
   'okay',
   'no',
   'yes',
   'ya',
   'yo',
   'hi',
   'oh',
   'ah',
   'hm',
   'hmm',
   'um',
   'uh',
   'er',
]);

export function isUnclearTranscript(
   text: string,
   language: 'en' | 'bn',
): boolean {
   const t = text.trim();

   if (!/[\p{L}\p{M}]/u.test(t)) return true; // only punctuation or digits

   const latin = (t.match(/\p{Script=Latin}/gu) ?? []).length;
   const bengali = (t.match(/\p{Script=Bengali}/gu) ?? []).length;

   // Letters of the wrong script only, such as Devanagari or Arabic in a Bangla session.
   const expected = language === 'bn' ? latin + bengali : latin;

   if (expected === 0) return true;

   // A tiny Latin fragment that is not a real word ("el"). Short Bangla replies like "না" are fine.
   const word = t.toLowerCase().replace(/[^a-z]/g, '');

   return bengali === 0 && latin <= 2 && !SHORT_WORDS.has(word);
}

type Turn = { speaker: 'examiner' | 'student'; text: string };

// Student turns that are clear enough to score. The examiner's turns are never judged this way.
export function withoutUnclearTurns<T extends Turn>(
   turns: T[],
   language: 'en' | 'bn',
): T[] {
   return turns.filter(
      (t) => t.speaker === 'examiner' || !isUnclearTranscript(t.text, language),
   );
}
