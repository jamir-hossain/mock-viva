import { SECTION_TARGET_CHARS } from './limits';

export type Section = { heading: string; text: string };

const MARKDOWN_HEADING = /^#{1,6}\s+(.+)$/;
const NUMBERED_HEADING = /^\d+(\.\d+)*[.)]?\s+\S/;
const NAMED_HEADING = /^(chapter|section|unit|part)\s+\d+/i;

const NUMBER_PREFIX = /^\d+(\.\d+)*[.)]?\s+/;

// A title is short and does not end like a sentence (a "1." numbering prefix does not count).
const isTitleLike = (line: string) =>
   line.length > 0 &&
   line.length <= 80 &&
   !/[.,;:!?]$/.test(line.replace(NUMBER_PREFIX, ''));

const SENTENCE_END = /[.!?:]$/;

// Words that may stay lower case inside a Title Case heading ("About the Role", "Terms and Conditions").
const SMALL_WORDS = new Set([
   'and',
   'or',
   'of',
   'in',
   'on',
   'to',
   'the',
   'a',
   'an',
   'for',
   'with',
   'vs',
   'at',
   'by',
   'from',
]);
const BULLET = /^[-*•–]\s/;

// "Work Experience", "About the Role": one to eight words, each starting with a capital or a digit
// (or a small connecting word), and no punctuation inside. A sentence or a contact line does not pass.
function isTitleCase(text: string): boolean {
   const words = text.split(/\s+/);

   if (words.length === 0 || words.length > 8) return false;
   if (!/^[\p{Lu}\d]/u.test(words[0])) return false;

   return words.every(
      (w) =>
         SMALL_WORDS.has(w.toLowerCase()) ||
         /^[\p{Lu}\d][\p{L}\d'’-]*$/u.test(w),
   );
}

// A short "Requirements:" line that introduces a list or a paragraph.
const isColonHeading = (line: string) =>
   line.length <= 40 && line.endsWith(':') && isTitleCase(line.slice(0, -1));

// A plain Title Case line that stands alone and is followed by real text (a paragraph or a list), as
// headings look in pasted notes, DOCX files and CVs. Needs a blank line before it, so a line inside a
// paragraph is never taken, and body-like text after it, so a list of short names is not either.
const isPlainTitle = (line: string, nextLine: string) =>
   line.length <= 60 &&
   !BULLET.test(line) &&
   !/[.,;:!?|@]/.test(line) &&
   isTitleCase(line) &&
   (nextLine.length >= 25 || BULLET.test(nextLine));

// `prevBlank`: the line is at the start or after a blank line. `afterSentence`: the previous line ended
// like a sentence. PDF text has no blank lines between paragraphs, so a numbered title that follows the
// end of a sentence counts too.
const looksLikeHeading = (
   line: string,
   prevBlank: boolean,
   afterSentence: boolean,
   nextBlankOrEnd: boolean,
   nextLine: string,
) => {
   if (MARKDOWN_HEADING.test(line)) return true;
   // "Requirements:" ends with a colon, which isTitleLike rejects, so it is checked before that.
   if (prevBlank && nextLine && isColonHeading(line)) return true;
   if (!isTitleLike(line)) return false;
   if (
      (NUMBERED_HEADING.test(line) || NAMED_HEADING.test(line)) &&
      (prevBlank || afterSentence)
   )
      return true;
   if (!prevBlank) return false;
   if (isPlainTitle(line, nextLine)) return true;

   // Short ALL-CAPS line with letters, standing on its own.
   return (
      nextBlankOrEnd &&
      line.length <= 60 &&
      /[A-Z]/.test(line) &&
      line === line.toUpperCase()
   );
};

// Splits at headings when the text has at least two; otherwise at ~3,000 characters on a paragraph boundary.
export function splitIntoSections(text: string): Section[] {
   const lines = text.split('\n');
   const sections: Section[] = [];
   let heading = '';
   let buffer: string[] = [];
   let headingCount = 0;

   const flush = () => {
      const body = buffer.join('\n').trim();

      if (body || heading) sections.push({ heading, text: body });
      buffer = [];
   };

   lines.forEach((raw, i) => {
      const line = raw.trim();
      const prevBlank = i === 0 || !lines[i - 1].trim();
      const nextBlank = i === lines.length - 1 || !lines[i + 1].trim();
      const afterSentence = i > 0 && SENTENCE_END.test(lines[i - 1].trim());
      // The next line with text, skipping blank lines: a heading may or may not have one after it.
      const nextLine =
         lines
            .slice(i + 1)
            .find((l) => l.trim())
            ?.trim() ?? '';

      if (
         !looksLikeHeading(line, prevBlank, afterSentence, nextBlank, nextLine)
      ) {
         buffer.push(raw);

         return;
      }
      flush();
      heading = line.replace(/^#{1,6}\s+/, '');
      headingCount++;
   });
   flush();

   if (headingCount < 2) return chunkByLength(text);

   // Heading-only sections (a title directly followed by another title) carry no text to ask about.
   return sections.filter((s) => s.text);
}

function chunkByLength(text: string): Section[] {
   const paragraphs = text.split(/\n{2,}/).flatMap((p) => hardSplit(p.trim()));
   const sections: Section[] = [];
   let current = '';

   for (const p of paragraphs.filter(Boolean)) {
      if (current && current.length + p.length + 2 > SECTION_TARGET_CHARS) {
         sections.push({ heading: '', text: current });
         current = '';
      }
      current = current ? `${current}\n\n${p}` : p;
   }
   if (current) sections.push({ heading: '', text: current });

   return sections;
}

// A single paragraph longer than the target is cut at the last space before the limit.
function hardSplit(paragraph: string): string[] {
   const parts: string[] = [];
   let rest = paragraph;
   while (rest.length > SECTION_TARGET_CHARS) {
      const cut = rest.lastIndexOf(' ', SECTION_TARGET_CHARS);
      const at = cut > 0 ? cut : SECTION_TARGET_CHARS;
      parts.push(rest.slice(0, at).trim());
      rest = rest.slice(at).trim();
   }
   parts.push(rest);

   return parts;
}
