'use client';

import { Menu } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Suspense, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
   Sheet,
   SheetContent,
   SheetDescription,
   SheetTitle,
   SheetTrigger,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { STUDENT_NAV } from './nav-config';
import { DrawerNav } from './sidebar';

// Students on a phone: a fixed 5-tab bar, no sidebar and no header. Account opens a full menu page.
const TAB_ORDER = ['Home', 'Materials', 'Practice', 'History', 'Account'];

function Tabs({ pathname }: { pathname: string }) {
   const tabs = TAB_ORDER.map((l) => STUDENT_NAV.find((i) => i.label === l)!);

   return (
      <nav
         aria-label="Main"
         className="flex shrink-0 border-t bg-background px-1 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:hidden print:hidden"
      >
         {tabs.map((t) => {
            const Icon = t.icon;
            const active = t.match(pathname);

            return (
               <Link
                  key={t.label}
                  href={t.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                     'flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold text-muted-foreground',
                     active && 'text-primary',
                  )}
               >
                  <Icon className="size-[22px]" />
                  {t.label}
               </Link>
            );
         })}
      </nav>
   );
}

function TabsWithPathname() {
   return <Tabs pathname={usePathname()} />;
}

export function MobileBottomNav() {
   return (
      <Suspense fallback={<Tabs pathname="" />}>
         <TabsWithPathname />
      </Suspense>
   );
}

// Owner on a phone: the menu button in the header (shown by AppShell) opens the sidebar as a drawer.
export function OwnerMenuButton() {
   const [open, setOpen] = useState(false);

   return (
      <div className="md:hidden">
         <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger
               render={
                  <Button
                     variant="ghost"
                     size="icon"
                     className="size-9"
                     aria-label="Open the menu"
                  />
               }
            >
               <Menu className="size-5" />
            </SheetTrigger>
            <SheetContent
               side="left"
               className="w-65 bg-card p-0 data-[side=left]:sm:max-w-65"
            >
               <SheetTitle className="sr-only">Menu</SheetTitle>
               <SheetDescription className="sr-only">
                  Admin pages
               </SheetDescription>
               <DrawerNav role="owner" onNavigate={() => setOpen(false)} />
            </SheetContent>
         </Sheet>
      </div>
   );
}
