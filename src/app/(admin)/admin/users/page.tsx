import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, PageSkeleton } from "@/components/ui/feedback";
import { getPageAdmin } from "@/lib/page-auth";
import { listAdminUsersQuerySchema } from "@/lib/validation/admin";
import { listUsers } from "@/services/admin/list-users";
import { UserRowActions } from "../user-row-actions";
import { AddExaminerForm } from "./add-examiner-form";

export const metadata: Metadata = { title: "Users · MockTalk Admin" };

type SearchParams = Promise<{ q?: string; cursor?: string }>;

const ROLE_LABEL = { student: "Student", examiner: "Examiner", owner: "Owner" };

export default function UsersPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold">Users</h1>
      <Suspense fallback={<PageSkeleton />}>
        <UsersContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function UsersContent({ searchParams }: { searchParams: SearchParams }) {
  const admin = await getPageAdmin();
  const raw = await searchParams;
  // Each value is checked on its own, so one bad value (a stale cursor) does not drop the others.
  const q = listAdminUsersQuerySchema.shape.q.safeParse(raw.q || undefined);
  const cursor = listAdminUsersQuerySchema.shape.cursor.safeParse(
    raw.cursor || undefined,
  );
  const query = {
    q: q.success ? q.data : undefined,
    cursor: cursor.success ? cursor.data : undefined,
  };
  const users = await listUsers({ ...query, limit: 20 });

  const href = (extra: Record<string, string>) => {
    const params = new URLSearchParams();
    if (query.q) params.set("q", query.q);
    for (const [k, v] of Object.entries(extra)) params.set(k, v);
    const text = params.toString();
    return text ? `/admin/users?${text}` : "/admin/users";
  };

  return (
    <div className="space-y-6">
      <AddExaminerForm />

      <form
        action="/admin/users"
        method="get"
        role="search"
        className="flex gap-2"
      >
        <label htmlFor="user-search" className="sr-only">
          Search users by name or email
        </label>
        <input
          id="user-search"
          name="q"
          defaultValue={query.q ?? ""}
          placeholder="Search name or email"
          maxLength={100}
          className="min-w-0 flex-1 rounded-md border border-foreground/20 bg-background px-3 py-2 text-sm sm:max-w-sm"
        />
        <button
          type="submit"
          className="rounded-md border border-foreground/20 px-4 py-2 text-sm font-medium hover:bg-foreground/5"
        >
          Search
        </button>
      </form>

      {users.items.length === 0 ? (
        <EmptyState title={query.q ? "No users match" : "No users yet"}>
          {query.q ? (
            <Link href="/admin/users" className="underline">
              Clear the search
            </Link>
          ) : null}
        </EmptyState>
      ) : (
        <div className="relative overflow-x-auto rounded-lg border border-foreground/15">
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead className="bg-foreground/5 text-xs uppercase text-foreground/60">
              <tr>
                <th scope="col" className="px-4 py-2 font-medium">
                  User
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  Role
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  Minutes used
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  Manage
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-foreground/10">
              {users.items.map((u) => (
                <tr key={u.id} className="align-top">
                  <td className="px-4 py-3">
                    <p className="font-medium">{u.name}</p>
                    <p className="break-all text-xs text-foreground/60">
                      {u.email}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    {ROLE_LABEL[u.role]}
                    {u.isDisabled ? (
                      <span className="ml-2 rounded-full bg-red-600/10 px-2 py-0.5 text-xs text-red-800 dark:text-red-300">
                        Disabled
                      </span>
                    ) : null}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    {u.minutesUsed} / {u.allowance}
                  </td>
                  <td className="px-4 py-3">
                    <UserRowActions
                      id={u.id}
                      name={u.name}
                      allowance={u.allowance}
                      isDisabled={u.isDisabled}
                      role={u.role}
                      isSelf={u.id === admin.id}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {users.nextCursor ? (
        <Link
          href={href({ cursor: users.nextCursor })}
          className="inline-block text-sm underline"
        >
          More users
        </Link>
      ) : null}
    </div>
  );
}
