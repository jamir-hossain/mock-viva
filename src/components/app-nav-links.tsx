"use client";

import { usePathname } from "next/navigation";
import { NavList } from "./nav-links";

// Marks the current page. The pathname is only known at request time, so the layout wraps this
// in Suspense and shows the same links without the highlight until it is ready.
export function AppNavLinks() {
  return <NavList pathname={usePathname()} />;
}
