'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';

type Updates = Record<string, string | number | null | undefined>;

/**
 * Next.js version of Inertia's `router.get(url, {...urlParams, ...changes})`:
 * keeps every current query param, applies the changes, and navigates. The table's
 * namespaced params (users_search, users_page, users_per_page) therefore stay in sync.
 * A null/empty value removes the param. `isPending` is true until the new data arrives.
 */
export function useTableQuery(routeUrl?: string) {
   const router = useRouter();
   const pathname = usePathname();
   const searchParams = useSearchParams();
   const [isPending, startTransition] = useTransition();

   function navigate(updates: Updates, mode: 'push' | 'replace' = 'push') {
      const params = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(updates)) {
         if (value === null || value === undefined || value === '') {
            params.delete(key);
         } else {
            params.set(key, String(value));
         }
      }
      const qs = params.toString();
      const url = `${routeUrl ?? pathname}${qs ? `?${qs}` : ''}`;
      startTransition(() => router[mode](url, { scroll: false }));
   }

   return {
      navigate,
      isPending,
      params: Object.fromEntries(searchParams.entries()),
   };
}
