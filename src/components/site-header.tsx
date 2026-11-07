import Link from "next/link";

// Public header for the landing and auth pages.
export function SiteHeader() {
  return (
    <header className="border-b border-foreground/10">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <Link href="/" className="text-lg font-semibold">
          MockTalk
        </Link>
        <nav aria-label="Account" className="flex gap-4 text-sm">
          <Link href="/login" className="hover:underline">
            Log in
          </Link>
          <Link href="/register" className="hover:underline">
            Sign up
          </Link>
        </nav>
      </div>
    </header>
  );
}
