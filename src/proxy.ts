import { authConfig } from '@/lib/auth.config';
import { routeAccess } from '@/lib/route-access';
import NextAuth from 'next-auth';
import { NextResponse } from 'next/server';

const { auth } = NextAuth(authConfig);

// Applies routeAccess() to every page below. The rules are in that file, where they are tested.
export const proxy = auth((req) => {
   const { nextUrl } = req;
   const access = routeAccess(nextUrl.pathname, req.auth?.user.role);

   if (!access) return;

   const target = new URL(access.redirectTo, nextUrl);

   if (access.keepReturnPath) {
      target.searchParams.set('callbackUrl', nextUrl.pathname);
   }

   return NextResponse.redirect(target);
});

// Page paths only; API routes check for themselves. Next.js reads this at build time, so it has to be
// literal strings (no spreads or template strings). tests/route-access.test.ts checks that it covers
// everything in route-access.ts.
export const config = {
   matcher: [
      '/dashboard/:path*',
      '/materials/:path*',
      '/sessions/:path*',
      '/history/:path*',
      '/progress/:path*',
      '/account/:path*',
      '/admin/:path*',
      '/login',
      '/register',
   ],
};
