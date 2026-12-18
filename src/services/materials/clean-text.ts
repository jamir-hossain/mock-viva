const PAGE_NUMBER_LINE = /^(page\s*)?\d{1,4}(\s*(of|\/)\s*\d{1,4})?$/i;

// Cleans text from any source: normalizes whitespace and line breaks, drops page-number lines.
export function cleanText(raw: string): string {
   return (
      raw
         .replace(/\r\n?/g, '\n')
         .replace(/ /g, ' ')
         // Soft hyphens, zero-width characters and control characters (except newline and tab).
         .replace(/[­​-‍﻿]/g, '')
         .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
         .split('\n')
         .map((line) => line.replace(/[ \t]+/g, ' ').trim())
         .filter((line) => !PAGE_NUMBER_LINE.test(line))
         .join('\n')
         .replace(/\n{3,}/g, '\n\n')
         .trim()
   );
}

const EDGE_LINES = 2;

// Header/footer lines repeat on most pages; remove the ones that show up at a page's edge
// on at least half the pages (and at least 3). Digits are masked so "Page 3" matches "Page 4".
export function removeRepeatedEdgeLines(pages: string[]): string[] {
   if (pages.length < 3) return pages;

   const mask = (l: string) => l.trim().replace(/\d+/g, '#');
   const edgeKeys = (lines: string[]) => {
      const nonEmpty = lines.filter((l) => l.trim());

      return new Set(
         [...nonEmpty.slice(0, EDGE_LINES), ...nonEmpty.slice(-EDGE_LINES)].map(
            mask,
         ),
      );
   };

   const counts = new Map<string, number>();
   const pageLines = pages.map((p) => p.split('\n'));
   for (const lines of pageLines) {
      for (const key of edgeKeys(lines))
         counts.set(key, (counts.get(key) ?? 0) + 1);
   }

   const threshold = Math.max(3, Math.ceil(pages.length / 2));
   const repeated = new Set(
      [...counts].filter(([, n]) => n >= threshold).map(([k]) => k),
   );

   if (repeated.size === 0) return pages;

   return pageLines.map((lines) => {
      const edges = edgeKeys(lines);

      return lines
         .filter(
            (l) => !(l.trim() && edges.has(mask(l)) && repeated.has(mask(l))),
         )
         .join('\n');
   });
}
