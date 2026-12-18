'use client';

import { usePathname } from 'next/navigation';
import { Suspense } from 'react';
import { navFor, type ShellRole } from './nav-config';

// The title shown in the header on pages that do not render their own breadcrumbs (the pages that are
// a menu item: Home, History...). It is hidden by CSS as soon as a page fills the breadcrumb slot.
function titleFor(role: ShellRole, pathname: string): string | null {
   for (const item of navFor(role)) {
      const child = item.children?.find((c) => c.match?.(pathname));

      if (child) return child.label;
      if (item.match(pathname)) return item.label;
   }

   return null;
}

function Title({ role }: { role: ShellRole }) {
   const title = titleFor(role, usePathname());

   if (!title) return null;

   return (
      <span className="truncate text-sm font-medium peer-not-empty:hidden">
         {title}
      </span>
   );
}

export function HeaderTitle({ role }: { role: ShellRole }) {
   return (
      <Suspense fallback={null}>
         <Title role={role} />
      </Suspense>
   );
}
