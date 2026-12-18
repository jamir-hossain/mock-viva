import { z } from 'zod';

// Server-side helpers for list pages. They build the `Pagination<T>` shape (see
// src/types/pagination.d.ts) and read the namespaced query params:
//   {filterKey}_search, {filterKey}_page, {filterKey}_per_page
// The filterKey is the same string the page passes to <TableFilter> and <TableFooter>.

export const TABLE_PAGE_SIZES = [10, 15, 20, 25];

export type ListParams = { search: string; page: number; perPage: number };

type RawSearchParams = Record<string, string | string[] | undefined>;

export function parseListParams(
   raw: RawSearchParams,
   filterKey: string,
   { defaultPerPage = 10, maxPerPage = 100 } = {},
): ListParams {
   const first = (key: string) => {
      const v = raw[`${filterKey}_${key}`];

      return Array.isArray(v) ? v[0] : v;
   };
   const schema = z.object({
      search: z.string().trim().max(100).catch(''),
      page: z.coerce.number().int().min(1).catch(1),
      perPage: z.coerce
         .number()
         .int()
         .min(1)
         .max(maxPerPage)
         .catch(defaultPerPage),
   });

   return schema.parse({
      search: first('search') ?? '',
      page: first('page'),
      perPage: first('per_page'),
   });
}

/** Search text is user input: escape it before it goes into a MongoDB `$regex`. */
export function escapeRegex(text: string): string {
   return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Clamp the requested page to the real range and tell the query how many rows to skip. */
export function resolvePage(total: number, page: number, perPage: number) {
   const lastPage = Math.max(1, Math.ceil(total / perPage));
   const currentPage = Math.min(Math.max(1, page), lastPage);

   return { currentPage, lastPage, skip: (currentPage - 1) * perPage };
}

type BuildArgs<T> = {
   data: T[];
   total: number;
   perPage: number;
   /** The page URL path, e.g. "/admin/users". */
   path: string;
   filterKey: string;
   /** Result of resolvePage(). */
   currentPage: number;
   lastPage: number;
   /** Search and per-page to keep in the generated page URLs. */
   params: Pick<ListParams, 'search' | 'perPage'>;
};

export function buildPagination<T>({
   data,
   total,
   perPage,
   path,
   filterKey,
   currentPage,
   lastPage,
   params,
}: BuildArgs<T>): Pagination<T> {
   const url = (page: number) => {
      const q = new URLSearchParams();

      if (params.search) q.set(`${filterKey}_search`, params.search);
      q.set(`${filterKey}_per_page`, String(params.perPage));
      q.set(`${filterKey}_page`, String(page));

      return `${path}?${q}`;
   };
   const prev = currentPage > 1 ? url(currentPage - 1) : null;
   const next = currentPage < lastPage ? url(currentPage + 1) : null;

   const links: Pagination<T>['links'] = [
      { url: prev, label: 'Previous', active: false },
   ];
   for (let p = 1; p <= lastPage; p++) {
      if (p !== 1 && p !== lastPage && Math.abs(p - currentPage) > 2) continue;
      links.push({ url: url(p), label: String(p), active: p === currentPage });
   }
   links.push({ url: next, label: 'Next', active: false });

   return {
      current_page: currentPage,
      data,
      first_page_url: url(1),
      from: data.length ? (currentPage - 1) * perPage + 1 : null,
      last_page: lastPage,
      last_page_url: url(lastPage),
      links,
      next_page_url: next,
      path,
      per_page: perPage,
      prev_page_url: prev,
      to: data.length ? (currentPage - 1) * perPage + data.length : null,
      total,
   };
}
