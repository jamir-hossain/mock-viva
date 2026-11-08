import Link from "next/link";
import { Suspense } from "react";
import { logoutAction } from "@/app/actions/auth";
import { AdminNavLinks, AdminNavList } from "@/components/admin-nav";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/feedback";
import { getPageAdmin } from "@/lib/page-auth";
import { getMe } from "@/services/users/get-me";

// The owner's own dashboard: a separate shell from the student pages, with its own menu.
export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <header className="border-b border-foreground/10 bg-foreground/[0.03]">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/admin" className="text-lg font-semibold">
            MockTalk{" "}
            <span className="text-sm font-normal text-foreground/60">
              Admin
            </span>
          </Link>
          <nav
            aria-label="Admin"
            className="order-last -mx-4 w-[calc(100%+2rem)] overflow-x-auto px-4 pb-1 sm:order-none sm:mx-0 sm:w-auto sm:overflow-visible sm:px-0 sm:pb-0"
          >
            <Suspense fallback={<AdminNavList pathname="" />}>
              <AdminNavLinks />
            </Suspense>
          </nav>
          <div className="ml-auto">
            <Suspense fallback={<Skeleton className="h-8 w-24" />}>
              <AdminMenu />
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

// Reads the login, so it sits behind its own Suspense boundary.
async function AdminMenu() {
  const owner = await getPageAdmin();
  const me = await getMe(owner.id);
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="hidden text-foreground/70 sm:inline">{me.name}</span>
      <form action={logoutAction}>
        <Button type="submit" variant="secondary" className="px-3 py-1">
          Log out
        </Button>
      </form>
    </div>
  );
}
