import { Logo } from '@/components/logo';
import { Skeleton } from '@/components/ui/feedback';
import { LinkButton } from '@/components/ui/link-button';
import { auth } from '@/lib/auth';
import { homeFor } from '@/lib/route-access';
import { connection } from 'next/server';
import { Suspense } from 'react';

// Public header for the landing page: logo on the left, and on the right either Log in and Sign up, or
// a Dashboard button when the visitor is already logged in.
export function SiteHeader() {
   return (
      <header className="border-b">
         <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 md:h-[72px] md:px-14">
            <Logo />
            {/* The page is static; reading the login happens behind its own Suspense boundary. */}
            <Suspense fallback={<Skeleton className="h-11 w-40 md:h-10" />}>
               <HeaderActions />
            </Suspense>
         </div>
      </header>
   );
}

async function HeaderActions() {
   // Wait for a real request first: reading the login uses random values, which cannot happen while the
   // static page is prerendered (Cache Components).
   await connection();
   const session = await auth();

   if (session?.user?.id) {
      return (
         <nav aria-label="Account" className="flex items-center">
            <LinkButton
               href={homeFor(session.user.role)}
               variant="outline"
               className="h-11 px-4 text-sm font-semibold md:h-10"
            >
               Dashboard
            </LinkButton>
         </nav>
      );
   }

   return (
      <nav aria-label="Account" className="flex items-center gap-1 md:gap-3">
         <LinkButton
            href="/login"
            variant="ghost"
            className="h-11 px-4 text-sm font-semibold md:h-10"
         >
            Log in
         </LinkButton>
         <LinkButton
            href="/register"
            className="h-11 px-4 text-sm font-semibold md:h-10"
         >
            Sign up
            <span className="hidden sm:inline"> free</span>
         </LinkButton>
      </nav>
   );
}
