import type { Role } from '@/lib/constants';

// Which page a visitor may open, decided from the path and the role in their login (undefined = not logged
// in). Kept free of Next.js so every combination can be tested. proxy.ts only applies the answer.
//
// This is an early, optimistic check (the proxy sees the login token, not the database). Pages and API
// routes still check the real user and role themselves.

// Pages for students (and examiners, who use the same app for now). The owner has the admin area.
export const STUDENT_AREA = [
   '/dashboard',
   '/materials',
   '/sessions',
   '/history',
   '/progress',
   '/account',
] as const;
export const AUTH_PAGES = ['/login', '/register'] as const;
export const ADMIN_AREA = '/admin';

const isUnder = (path: string, base: string) =>
   path === base || path.startsWith(`${base}/`);

export const homeFor = (role: Role) =>
   role === 'owner' ? '/admin' : '/dashboard';

export type Access = { redirectTo: string; keepReturnPath?: boolean } | null;

export function routeAccess(path: string, role: Role | undefined): Access {
   // Someone who is logged in has no business on the login or sign-up page: send them home.
   if (AUTH_PAGES.some((p) => isUnder(path, p))) {
      return role ? { redirectTo: homeFor(role) } : null;
   }

   // Everything else here needs a login. After logging in the visitor returns to this page.
   if (!role) return { redirectTo: '/login', keepReturnPath: true };

   // Only the owner may open the admin area.
   if (isUnder(path, ADMIN_AREA) && role !== 'owner') {
      return { redirectTo: homeFor(role) };
   }
   // And the owner has a separate dashboard instead of the student pages.
   if (role === 'owner' && STUDENT_AREA.some((p) => isUnder(path, p))) {
      return { redirectTo: homeFor(role) };
   }

   return null;
}
