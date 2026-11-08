import Link from "next/link";
import { Suspense } from "react";
import { AppNavLinks } from "@/components/app-nav-links";
import { NavList } from "@/components/nav-links";
import { Skeleton } from "@/components/ui/feedback";
import { UserMenu } from "@/components/user-menu";

// The shell is static; only the user menu reads the session, behind its own boundary.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="border-b border-foreground/10 print:hidden">
        {/* On a phone the menu drops to its own row and scrolls sideways instead of overflowing. */}
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/dashboard" className="text-lg font-semibold">
            MockTalk
          </Link>
          <nav
            aria-label="Main"
            className="order-last -mx-4 w-[calc(100%+2rem)] overflow-x-auto px-4 pb-1 sm:order-none sm:mx-0 sm:w-auto sm:overflow-visible sm:px-0 sm:pb-0"
          >
            <Suspense fallback={<NavList pathname="" />}>
              <AppNavLinks />
            </Suspense>
          </nav>
          <div className="ml-auto">
            <Suspense fallback={<Skeleton className="h-8 w-24" />}>
              <UserMenu />
            </Suspense>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        {children}
      </main>
    </>
  );
}
