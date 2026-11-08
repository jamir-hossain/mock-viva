import Link from "next/link";

export const NAV_LINKS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/materials", label: "Materials" },
  { href: "/sessions/new", label: "New session" },
  { href: "/history", label: "History" },
  { href: "/progress", label: "Progress" },
];

export function NavList({ pathname }: { pathname: string }) {
  return (
    <ul className="flex gap-4 whitespace-nowrap text-sm">
      {NAV_LINKS.map((l) => {
        const active = pathname === l.href || pathname.startsWith(`${l.href}/`);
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
