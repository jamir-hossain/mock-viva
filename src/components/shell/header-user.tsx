import { Skeleton } from '@/components/ui/feedback';
import { getPageUser } from '@/lib/page-auth';
import { getMe } from '@/services/users/get-me';
import { connection } from 'next/server';
import { Suspense } from 'react';
import type { ShellRole } from './nav-config';
import { UserMenu } from './user-menu';

// Reads the login, so the static shell renders it behind its own Suspense boundary.
async function HeaderUserContent({ role }: { role: ShellRole }) {
   // Wait for a real request first: reading the login uses random values, which cannot happen while the
   // static shell is prerendered (Cache Components).
   await connection();
   const user = await getPageUser();
   const me = await getMe(user.id);

   return (
      <UserMenu
         name={me.name}
         email={me.email}
         avatar={me.avatar}
         role={role}
      />
   );
}

export function HeaderUser({ role }: { role: ShellRole }) {
   return (
      <Suspense fallback={<Skeleton className="size-10 rounded-full" />}>
         <HeaderUserContent role={role} />
      </Suspense>
   );
}
