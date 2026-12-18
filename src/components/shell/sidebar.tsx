'use client';

import { logoutAction } from '@/app/actions/auth';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuGroup,
   DropdownMenuItem,
   DropdownMenuLabel,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ChevronDown, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Suspense, useState } from 'react';
import {
   navFor,
   type NavChild,
   type NavItem,
   type ShellRole,
} from './nav-config';

type BodyProps = {
   role: ShellRole;
   pathname: string;
   /** The phone drawer is always expanded and closes itself when a link is chosen. */
   drawer?: boolean;
   onNavigate?: () => void;
};

// In the compact rail only the mark stays; the name is hidden (the drawer never uses the rail).
export function Logo({ collapsible }: { collapsible?: boolean }) {
   return (
      <Link
         href="/"
         aria-label="MockTalk"
         className={cn(
            'flex items-center gap-2.5 px-3 pt-2 pb-4',
            collapsible && 'compact:justify-center compact:px-0',
         )}
      >
         <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-sm font-extrabold text-primary-foreground">
            M
         </span>
         <span
            className={cn(
               'text-[17px] font-bold tracking-tight',
               collapsible && 'compact:hidden',
            )}
         >
            MockTalk
         </span>
      </Link>
   );
}

function submitLogout() {
   (
      document.getElementById('sidebar-logout') as HTMLFormElement | null
   )?.requestSubmit();
}

function Row({
   item,
   active,
   drawer,
   onNavigate,
}: {
   item: NavItem;
   active: boolean;
   drawer?: boolean;
   onNavigate?: () => void;
}) {
   const Icon = item.icon;

   // The same element is a row when expanded and a 56px tile (icon over a 10px label) when compact.
   return (
      <Link
         href={item.href}
         onClick={onNavigate}
         aria-current={active ? 'page' : undefined}
         className={cn(
            'flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors hover:bg-sidebar-accent/60',
            !drawer &&
               'compact:h-14 compact:flex-col compact:justify-center compact:gap-0.5 compact:px-0',
            active && 'bg-sidebar-accent text-sidebar-accent-foreground',
         )}
      >
         <Icon className="size-5 shrink-0" />
         <span
            className={cn(
               !drawer &&
                  'compact:text-[10px] compact:leading-tight compact:font-semibold',
            )}
         >
            {item.label}
         </span>
      </Link>
   );
}

function ChildRow({
   child,
   active,
   onNavigate,
}: {
   child: NavChild;
   active: boolean;
   onNavigate?: () => void;
}) {
   const Icon = child.icon;
   const cls = cn(
      'flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-sm text-muted-foreground hover:bg-muted',
      active && 'bg-muted font-semibold text-foreground',
   );

   if (child.action === 'logout') {
      return (
         <Button
            type="submit"
            form="sidebar-logout"
            variant="ghost"
            className={cn(cls, 'justify-start font-normal')}
         >
            <Icon className="size-4" />
            {child.label}
         </Button>
      );
   }

   return (
      <Link
         href={child.href!}
         onClick={onNavigate}
         aria-current={active ? 'page' : undefined}
         className={cls}
      >
         <Icon className="size-4" />
         {child.label}
      </Link>
   );
}

function Parent({
   item,
   pathname,
   drawer,
   onNavigate,
}: {
   item: NavItem;
   pathname: string;
   drawer?: boolean;
   onNavigate?: () => void;
}) {
   const childActive = item.children!.some((c) => c.match?.(pathname));
   // null = follow the page: the accordion opens by itself when a child page is showing.
   const [userOpen, setUserOpen] = useState<boolean | null>(null);
   const open = userOpen ?? childActive;
   const Icon = item.icon;

   return (
      <>
         {/* Expanded: accordion with a tree line. */}
         <div className={cn(!drawer && 'compact:hidden')}>
            <Button
               type="button"
               variant="ghost"
               aria-expanded={open}
               onClick={() => setUserOpen(!open)}
               className={cn(
                  'h-10 w-full justify-between rounded-lg px-3 text-sm font-medium transition-colors hover:bg-sidebar-accent/60',
                  childActive &&
                     'bg-sidebar-accent text-sidebar-accent-foreground',
               )}
            >
               <span className="flex items-center gap-3">
                  <Icon className="size-5" />
                  {item.label}
               </span>
               <ChevronDown
                  className={cn(
                     'size-4 transition-transform',
                     open && 'rotate-180',
                  )}
               />
            </Button>
            {open && (
               <div className="mt-0.5 ml-6 flex flex-col gap-0.5 border-l border-border pl-2">
                  {item.children!.map((c) => (
                     <ChildRow
                        key={c.label}
                        child={c}
                        active={!!c.match?.(pathname)}
                        onNavigate={onNavigate}
                     />
                  ))}
               </div>
            )}
         </div>

         {/* Compact: a tile that opens a dropdown on its right. */}
         {!drawer && (
            <div className="hidden compact:block">
               <DropdownMenu>
                  <DropdownMenuTrigger
                     className={cn(
                        'flex h-14 w-full cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg text-sm font-medium outline-none hover:bg-sidebar-accent/60 focus-visible:ring-3 focus-visible:ring-ring/50',
                        childActive &&
                           'bg-sidebar-accent text-sidebar-accent-foreground',
                     )}
                  >
                     <Icon className="size-5" />
                     <span className="flex items-center text-[10px] leading-tight font-semibold">
                        {item.label}
                        <ChevronRight className="size-2.5 opacity-70" />
                     </span>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                     side="right"
                     align="end"
                     sideOffset={8}
                     className="min-w-44"
                  >
                     <DropdownMenuGroup>
                        <DropdownMenuLabel className="text-[11px] font-bold tracking-wider uppercase">
                           {item.label}
                        </DropdownMenuLabel>
                        {item.children!.map((c) => {
                           const CIcon = c.icon;

                           return c.action === 'logout' ? (
                              <DropdownMenuItem
                                 key={c.label}
                                 onClick={submitLogout}
                              >
                                 <CIcon />
                                 {c.label}
                              </DropdownMenuItem>
                           ) : (
                              <DropdownMenuItem
                                 key={c.label}
                                 render={<Link href={c.href!} />}
                              >
                                 <CIcon />
                                 {c.label}
                              </DropdownMenuItem>
                           );
                        })}
                     </DropdownMenuGroup>
                  </DropdownMenuContent>
               </DropdownMenu>
            </div>
         )}
      </>
   );
}

function SidebarBody({ role, pathname, drawer, onNavigate }: BodyProps) {
   const items = navFor(role);

   return (
      <div className="flex h-full flex-col gap-0.5 p-2">
         <form id="sidebar-logout" action={logoutAction} />
         {drawer ? <Logo /> : <Logo collapsible />}
         <p
            className={cn(
               'px-3 pb-1.5 text-[11px] font-bold tracking-wider text-muted-foreground uppercase',
               !drawer && 'compact:hidden',
            )}
         >
            {role === 'owner' ? 'Admin' : 'Menu'}
         </p>
         <nav aria-label="Main" className="flex flex-col gap-0.5">
            {items.map((item) =>
               item.children ? (
                  <Parent
                     key={item.label}
                     item={item}
                     pathname={pathname}
                     drawer={drawer}
                     onNavigate={onNavigate}
                  />
               ) : (
                  <Row
                     key={item.label}
                     item={item}
                     active={item.match(pathname)}
                     drawer={drawer}
                     onNavigate={onNavigate}
                  />
               ),
            )}
         </nav>
      </div>
   );
}

// usePathname needs a Suspense boundary on a static layout; until it resolves the same menu is
// shown without the highlight.
function WithPathname(props: Omit<BodyProps, 'pathname'>) {
   return <SidebarBody {...props} pathname={usePathname()} />;
}

export function AppSidebar({ role }: { role: ShellRole }) {
   return (
      <aside className="hidden w-60 shrink-0 overflow-y-auto border-r bg-card text-card-foreground shadow-sm md:block print:hidden compact:w-22">
         <Suspense fallback={<SidebarBody role={role} pathname="" />}>
            <WithPathname role={role} />
         </Suspense>
      </aside>
   );
}

// The drawer used on phones by the owner (students get the bottom bar instead).
export function DrawerNav({
   role,
   onNavigate,
}: {
   role: ShellRole;
   onNavigate: () => void;
}) {
   return (
      <Suspense fallback={<SidebarBody role={role} pathname="" drawer />}>
         <WithPathname role={role} drawer onNavigate={onNavigate} />
      </Suspense>
   );
}
