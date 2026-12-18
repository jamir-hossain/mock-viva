import { Appearance } from '@/components/appearance';
import { Logo } from '@/components/logo';
import type { ReactNode } from 'react';
import { HeaderTitle } from './header-title';
import { HeaderUser } from './header-user';
import { MobileBottomNav, OwnerMenuButton } from './mobile-nav';
import type { ShellRole } from './nav-config';
import { AppSidebar } from './sidebar';
import { SidebarTrigger } from './sidebar-trigger';

// The signed-in layout (after the reference dashboard): an inset page next to a sidebar (240px, or an
// 88px rail on desktop), a fixed glass header on every screen size, a bottom tab bar for students and
// examiners on phones, and the sidebar as a drawer for the owner on phones.
// Static on purpose (cacheComponents): nothing here reads the session.
export function AppShell({
   role,
   children,
}: {
   role: ShellRole;
   children: ReactNode;
}) {
   return (
      <div className="flex h-svh print:block print:h-auto">
         <AppSidebar role={role} />
         <div className="flex min-w-0 flex-1 flex-col bg-muted/50 dark:bg-background print:block print:bg-transparent">
            {/* No rounded box: header and content sit straight on the page background, and the sidebar
                is the card (white, with a border and a soft shadow), like the reference dashboard. */}
            {/* The page scrolls under the header, so the header's blur shows what passes behind it. */}
            <main
               id="main"
               className="relative isolate flex-1 overflow-x-clip overflow-y-auto print:overflow-visible"
            >
               {/* A faint glow at the top of every page, like the reference dashboard. */}
               <div
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-96 bg-[radial-gradient(ellipse_55%_100%_at_50%_0%,var(--soft),transparent)] opacity-50 dark:opacity-30 print:hidden"
               />
               <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-2 px-4 backdrop-blur-sm transition-[height] ease-linear print:hidden md:compact:h-12">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                     {role === 'owner' && <OwnerMenuButton />}
                     {/* Students have no sidebar on a phone, so the logo takes the menu button's place. */}
                     {role === 'student' && (
                        <Logo
                           href="/dashboard"
                           showName={false}
                           className="md:hidden"
                        />
                     )}
                     <div className="hidden md:block">
                        <SidebarTrigger />
                     </div>
                     {/* Pages fill this with their breadcrumb trail (components/breadcrumbs.tsx). */}
                     <div
                        id="header-breadcrumbs"
                        className="peer min-w-0 overflow-hidden"
                     />
                     <HeaderTitle role={role} />
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                     <Appearance />
                     <HeaderUser role={role} />
                  </div>
               </header>
               <div className="mx-auto w-full max-w-6xl px-4 pt-2 pb-6 md:px-8 md:pb-8 print:p-0">
                  {children}
               </div>
            </main>
            {role === 'student' && <MobileBottomNav />}
         </div>
      </div>
   );
}
