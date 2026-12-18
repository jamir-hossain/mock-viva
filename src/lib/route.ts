/**
 * Query-string params of a URL (or a bare path) as a plain object. The table components
 * read the pagination URLs this way to find the page number.
 */
export function getQueryParams(url: string): Record<string, string> {
   const queryStart = url.indexOf('?');

   if (queryStart === -1) return {};

   const hashStart = url.indexOf('#', queryStart);
   const query = url.slice(
      queryStart + 1,
      hashStart === -1 ? undefined : hashStart,
   );

   return Object.fromEntries(new URLSearchParams(query));
}
