"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export const ADMIN_LINKS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/costs", label: "AI costs" },
  { href: "/admin/disputes", label: "Disputes" },
];

// Overview is only active on its own page; the others also cover their sub-pages.
const isActive = (pathname: string, href: string) =>
  href === "/admin"
    ? pathname === href
    : pathname === href || pathname.startsWith(`${href}/`);

export function AdminNavList({ pathname }: { pathname: string }) {
  return (
    <ul className="flex gap-4 whitespace-nowrap text-sm">
      {ADMIN_LINKS.map((l) => {
        const active = isActive(pathname, l.href);
        return (
          <li key={l.href}>
            <Link
              href={l.href}
              aria-current={active ? "page" : undefined}
              className={
                active
                  ? "font-semibold underline underline-offset-4"
                  : "hover:underline"
              }
            >
              {l.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

// The pathname is only known at request time, so the layout wraps this in Suspense and shows the same
// links without the highlight until it is ready.
export function AdminNavLinks() {
  return <AdminNavList pathname={usePathname()} />;
}
