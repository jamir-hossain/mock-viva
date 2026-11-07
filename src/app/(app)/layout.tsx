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
      <header className="border-b border-foreground/10">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-6">
            <Link href="/dashboard" className="text-lg font-semibold">
              MockTalk
            </Link>
            <nav aria-label="Main">
              <Suspense fallback={<NavList pathname="" />}>
                <AppNavLinks />
              </Suspense>
            </nav>
          </div>
          <Suspense fallback={<Skeleton className="h-8 w-24" />}>
            <UserMenu />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        {children}
      </main>
    </>
  );
}
