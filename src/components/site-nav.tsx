import Link from "next/link";

// Links to pages that arrive in later weeks are added as those pages exist.
const links = [{ href: "/", label: "Home" }];

export function SiteNav() {
  return (
    <header className="border-b border-foreground/10">
      <nav className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <Link href="/" className="text-lg font-semibold">
          MockTalk
        </Link>
        <ul className="flex gap-4 text-sm">
          {links.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="hover:underline">
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
