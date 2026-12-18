'use client';

import { logoutAction } from '@/app/actions/auth';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuGroup,
   DropdownMenuItem,
   DropdownMenuLabel,
   DropdownMenuSeparator,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { UserAvatar } from '@/components/user-avatar';
import { ChartNoAxesColumn, CreditCard, LogOut, User } from 'lucide-react';
import Link from 'next/link';
import type { ShellRole } from './nav-config';

type Props = {
   name: string;
   email: string;
   avatar: string | null;
   role: ShellRole;
};

// The account menu at the right end of the header (like the reference dashboard): who you are, a few
// links, and Log out. The owner has no student pages, so the owner only gets Log out.
export function UserMenu({ name, email, avatar, role }: Props) {
   return (
      <DropdownMenu>
         <DropdownMenuTrigger className="cursor-pointer">
            <UserAvatar name={name} avatar={avatar} />
         </DropdownMenuTrigger>

         <DropdownMenuContent className="w-56" align="end">
            <DropdownMenuGroup>
               <DropdownMenuLabel className="p-0 font-normal">
                  <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                     <UserAvatar name={name} avatar={avatar} />
                     <div className="grid min-w-0 flex-1 leading-tight">
                        <span className="truncate font-medium">{name}</span>
                        <span className="truncate text-xs text-muted-foreground">
                           {email}
                        </span>
                     </div>
                  </div>
               </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            {role === 'student' ? (
               <>
                  <DropdownMenuGroup>
                     <DropdownMenuItem
                        render={<Link href="/account/profile" />}
                     >
                        <User />
                        Profile
                     </DropdownMenuItem>
                     <DropdownMenuItem render={<Link href="/progress" />}>
                        <ChartNoAxesColumn />
                        Progress
                     </DropdownMenuItem>
                     <DropdownMenuItem render={<Link href="/account/usage" />}>
                        <CreditCard />
                        Usage &amp; plan
                     </DropdownMenuItem>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
               </>
            ) : null}
            <DropdownMenuItem onClick={() => void logoutAction()}>
               <LogOut />
               Log out
            </DropdownMenuItem>
         </DropdownMenuContent>
      </DropdownMenu>
   );
}
