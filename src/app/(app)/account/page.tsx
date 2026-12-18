import { Suspense } from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import {
   ChartNoAxesColumn,
   ChevronRight,
   CreditCard,
   LogOut,
   User,
   type LucideIcon,
} from 'lucide-react';
import { logoutAction } from '@/app/actions/auth';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { PageSkeleton } from '@/components/ui/feedback';
import { getPageUser } from '@/lib/page-auth';
import { getMe } from '@/services/users/get-me';
import { ProfileContent } from './profile-content';

export const metadata: Metadata = { title: 'Account · MockTalk' };

// Phones get a menu (the bottom bar has no room for the account pages); desktops show the profile.
export default function AccountPage() {
   return (
      <>
         <div className="md:hidden">
            <PageHeader title="Account" />
            <Suspense fallback={<PageSkeleton />}>
               <AccountMenu />
            </Suspense>
         </div>
         <div className="hidden md:block">
            <PageHeader
               title="Profile"
               description="Your name, call language and account."
            />
            <Suspense fallback={<PageSkeleton />}>
               <ProfileContent />
            </Suspense>
         </div>
      </>
   );
}

const ROW =
   'flex h-[52px] w-full items-center gap-3 px-4 text-[15px] font-medium transition-colors active:bg-muted/60';

function MenuLink({
   href,
   icon: Icon,
   label,
}: {
   href: string;
   icon: LucideIcon;
   label: string;
}) {
   return (
      <li>
         <Link href={href} className={ROW}>
            <Icon className="size-5 text-muted-foreground" />
            <span className="flex-1">{label}</span>
            <ChevronRight className="size-5 text-muted-foreground" />
         </Link>
      </li>
   );
}

async function AccountMenu() {
   const user = await getPageUser();
   const me = await getMe(user.id);
   const initials =
      me.name
         .split(/\s+/)
         .filter(Boolean)
         .slice(0, 2)
         .map((w) => w[0]?.toUpperCase())
         .join('') || '?';

   return (
      <div className="space-y-4">
         <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
            <MenuLink
               href="/progress"
               icon={ChartNoAxesColumn}
               label="Progress"
            />
            <MenuLink
               href="/account/usage"
               icon={CreditCard}
               label="Usage & plan"
            />
            <MenuLink href="/account/profile" icon={User} label="Profile" />
            <li>
               <form action={logoutAction}>
                  <Button
                     type="submit"
                     variant="ghost"
                     className={`${ROW} text-destructive`}
                  >
                     <LogOut className="size-5" />
                     <span className="flex-1 text-left">Log out</span>
                  </Button>
               </form>
            </li>
         </ul>

         <div className="flex items-center gap-3 rounded-2xl border bg-card p-4">
            <span
               aria-hidden
               className="flex size-12 shrink-0 items-center justify-center rounded-full bg-soft text-base font-bold text-soft-foreground"
            >
               {initials}
            </span>
            <div className="min-w-0">
               <p className="truncate text-[15px] font-semibold">{me.name}</p>
               <p className="truncate text-[13px] text-muted-foreground">
                  {me.email}
               </p>
            </div>
         </div>
      </div>
   );
}
