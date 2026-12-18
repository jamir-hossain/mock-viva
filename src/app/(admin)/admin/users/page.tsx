import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Users } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { TableEmptyRow } from '@/components/table/table-empty-row';
import { TableFilter } from '@/components/table/table-filter';
import { TableFooter } from '@/components/table/table-footer';
import { TableHeader } from '@/components/table/table-header';
import { UserAvatar } from '@/components/user-avatar';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, PageSkeleton } from '@/components/ui/feedback';
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table';
import { getPageAdmin } from '@/lib/page-auth';
import { parseListParams, TABLE_PAGE_SIZES } from '@/lib/pagination';
import {
   listUsersPage,
   USERS_FILTER_KEY,
} from '@/services/admin/list-users-page';
import { ActiveBadge, RoleBadge } from '../badges';
import { UserRowActions } from '../user-row-actions';
import { AddExaminerForm } from './add-examiner-form';

export const metadata: Metadata = { title: 'Users · MockTalk Admin' };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function UsersPage({
   searchParams,
}: {
   searchParams: SearchParams;
}) {
   return (
      <>
         <PageHeader
            title="Users"
            description="Students, examiners and owners."
         />
         <Suspense fallback={<PageSkeleton />}>
            <UsersContent searchParams={searchParams} />
         </Suspense>
      </>
   );
}

async function UsersContent({ searchParams }: { searchParams: SearchParams }) {
   const admin = await getPageAdmin();
   const params = parseListParams(await searchParams, USERS_FILTER_KEY);
   const users = await listUsersPage(params, '/admin/users');

   const actions = (u: AdminUserRow) => (
      <UserRowActions
         id={u.id}
         name={u.name}
         allowance={u.allowance}
         isDisabled={u.isDisabled}
         role={u.role}
         isSelf={u.id === admin.id}
      />
   );

   return (
      <div className="space-y-4">
         <AddExaminerForm />

         <Card className="gap-0 py-0">
            <TableFilter
               data={users}
               title="All users"
               globalSearch
               tablePageSizes={TABLE_PAGE_SIZES}
               filterKey={USERS_FILTER_KEY}
            />

            {/* Tablet and desktop: a table. */}
            <CardContent className="hidden p-0 md:block">
               <Table>
                  <TableHeader
                     columns={[
                        { label: 'Avatar', className: 'w-20 px-6 py-3' },
                        { label: 'Name', className: 'px-6 py-3' },
                        { label: 'Email', className: 'px-6 py-3' },
                        { label: 'Role', className: 'px-6 py-3' },
                        { label: 'Status', className: 'px-6 py-3' },
                        { label: 'Action', className: 'px-6 py-3 text-end' },
                     ]}
                  />
                  <TableBody>
                     {users.data.length === 0 && (
                        <TableEmptyRow colSpan={6} icon={Users}>
                           {params.search
                              ? 'No users match your search.'
                              : 'No users yet.'}
                        </TableEmptyRow>
                     )}
                     {users.data.map((u) => (
                        <TableRow key={u.id}>
                           <TableCell className="px-6 py-4">
                              <UserAvatar name={u.name} avatar={u.avatar} />
                           </TableCell>
                           <TableCell className="px-6 py-4 font-medium">
                              {u.name}
                           </TableCell>
                           <TableCell className="px-6 py-4 break-all whitespace-normal text-muted-foreground">
                              {u.email}
                           </TableCell>
                           <TableCell className="px-6 py-4">
                              <RoleBadge role={u.role} />
                           </TableCell>
                           <TableCell className="px-6 py-4">
                              <ActiveBadge isDisabled={u.isDisabled} />
                           </TableCell>
                           <TableCell className="px-6 py-4">
                              {actions(u)}
                           </TableCell>
                        </TableRow>
                     ))}
                  </TableBody>
               </Table>
            </CardContent>

            {/* Phones: one card per user. */}
            <div className="md:hidden">
               {users.data.length === 0 ? (
                  <div className="px-4 pb-4">
                     <EmptyState
                        title={
                           params.search ? 'No users match' : 'No users yet'
                        }
                     />
                  </div>
               ) : (
                  <ul className="divide-y border-t">
                     {users.data.map((u) => (
                        <li key={u.id} className="space-y-3 p-4">
                           <div className="flex items-start justify-between gap-3">
                              <div className="flex min-w-0 items-center gap-3">
                                 <UserAvatar
                                    name={u.name}
                                    avatar={u.avatar}
                                    className="size-10"
                                 />
                                 <div className="min-w-0">
                                    <p className="truncate text-[15px] font-semibold">
                                       {u.name}
                                    </p>
                                    <p className="truncate text-[13px] text-muted-foreground">
                                       {u.email}
                                    </p>
                                 </div>
                              </div>
                              <ActiveBadge isDisabled={u.isDisabled} />
                           </div>
                           <div className="flex items-center gap-2 text-xs text-muted-foreground">
                              <RoleBadge role={u.role} />
                              <span>
                                 {u.minutesUsed} / {u.allowance} min this month
                              </span>
                           </div>
                           {actions(u)}
                        </li>
                     ))}
                  </ul>
               )}
            </div>

            <TableFooter
               paginationInfo={users}
               paginationKey={USERS_FILTER_KEY}
            />
         </Card>
      </div>
   );
}

type AdminUserRow = Awaited<ReturnType<typeof listUsersPage>>['data'][number];
