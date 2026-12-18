---
name: data-list
description: "Governs how to build any list/table view that fetches records from the database and shows them in a Next.js page. Activate whenever: creating or changing a page that lists records (users, materials, sessions, costs, disputes, or any collection); writing a service that returns a list; adding search, paging or a per-page control to a table; or using TableFilter, TableHeader, TableFooter, TableEmptyRow, TablePanel or ActionsDropdown. Also triggers on 'list page', 'index page', 'show table', 'paginated data', 'pagination', 'rows per page', 'search box', or 'date format on frontend'."
---

# Data List Pattern (Next.js)

This is the Next.js version of the `data-list` skill from the Laravel know-desk project. The concepts are the same: three layers (service, page, shared table components), one `Pagination<T>` shape, query params namespaced by a `filterKey`, dates formatted only in the UI. Only the transport changes: Inertia props become a **Server Component that reads `searchParams`**, and `router.get` becomes `router.push` (through `useTableQuery`).

| Laravel (know-desk)                           | Next.js (here)                                                   |
| --------------------------------------------- | ---------------------------------------------------------------- |
| `app/Services/UserService::getUsers($data)`   | `src/services/{context}/list-users.ts` (`listUsers(...)`)        |
| `$request->all()` merged with options         | `parseListParams(await searchParams, "users")` + options         |
| Controller `index()` + `Inertia::render`      | Server Component `page.tsx` (calls `requireUser`, then service)  |
| `Pagination<T>` global type (`index.d.ts`)    | `src/types/pagination.d.ts` (same fields, global, no import)     |
| `router.get(url, {...urlParams, ...change})`  | `useTableQuery(routeUrl).navigate(change)` (`router.push`)       |
| `router.delete()` in `DeleteModal`            | `apiFetch(route, {method:"DELETE"})` then `router.refresh()`     |
| `date-fns` `format()`                         | `formatDate()` in `src/lib/format-date.ts` (Intl, no new dep)    |

Files that already exist (use them, do not rebuild):

- `src/types/pagination.d.ts`: global `Pagination<T>` and `TableCommon`.
- `src/lib/pagination.ts`: `parseListParams`, `resolvePage`, `buildPagination`, `escapeRegex`, `TABLE_PAGE_SIZES`.
- `src/lib/route.ts`: `getQueryParams(url)`. `src/lib/format-date.ts`: `formatDate()`.
- `src/components/table/`: `table-filter`, `table-header`, `table-footer`, `table-page-size`, `table-empty-row`, `table-panel`, `search-input`, `use-table-query`.
- `src/components/actions-dropdown.tsx`, `src/components/delete-modal.tsx`.
- shadcn parts: `ui/table`, `ui/card`, `ui/dropdown-menu`, `ui/dialog`, `ui/tooltip`, `ui/button` (Base UI based: triggers use the `render` prop, not `asChild`).

## 1. Service (data access)

Every list query lives in a service in `src/services/{context}/`. The page never contains a Mongoose query. Follow the repo rules too: auth and ownership are in the query, input is validated, the service returns DTOs and never raw documents (`toXxxDto`).

**Query-param naming (the table components depend on it).** All params are prefixed with the table's `filterKey`:

- search: `{filterKey}_search` (`users_search`)
- page: `{filterKey}_page` (`users_page`)
- per page: `{filterKey}_per_page` (`users_per_page`)

The prefix stops two tables on one page from colliding. `parseListParams(raw, "users")` reads exactly these and Zod-validates them (bad values fall back to page 1 and the default size; per-page is capped).

Offset pagination: count first, clamp the page, then skip. The service returns `Pagination<Dto>`.

```ts
// src/services/admin/list-users.ts
import { connectDb } from "@/lib/db";
import { buildPagination, escapeRegex, resolvePage, type ListParams } from "@/lib/pagination";
import { User } from "@/models/user";
import { toUserDto, type UserDto } from "./user-dto";

export const USERS_FILTER_KEY = "users";

export async function listUsers(
  params: ListParams,
  path: string, // the page path, used to build the page URLs: "/admin/users"
): Promise<Pagination<UserDto>> {
  await connectDb();

  const filter = params.search
    ? {
        $or: [
          { name: { $regex: escapeRegex(params.search), $options: "i" } },
          { email: { $regex: escapeRegex(params.search), $options: "i" } },
        ],
      }
    : {};

  const total = await User.countDocuments(filter);
  const { currentPage, lastPage, skip } = resolvePage(total, params.page, params.perPage);

  const rows = await User.find(filter)
    .sort({ createdAt: -1, _id: -1 }) // stable order, or rows jump between pages
    .skip(skip)
    .limit(params.perPage)
    .lean();

  return buildPagination({
    data: rows.map(toUserDto),
    total,
    perPage: params.perPage,
    path,
    filterKey: USERS_FILTER_KEY,
    currentPage,
    lastPage,
    params,
  });
}
```

Notes:

- Never use `$regex` with raw user text: always `escapeRegex`.
- Add a MongoDB index for the sort and for any field you search (`src/commands/db-indexes.ts` / the model file).
- Not paginated? Return `Dto[]` and skip the helpers (see section 5).
- If the data needs relations (like a user name on a cost row), batch-load them with one `$in` query after the page is cut, as `list-costs.ts` does. Do not query per row.
- Never reshape or format values for display in the service (no date strings, no "$0.04" text). Return raw values.

## 2. Dates (UI only)

DTOs carry ISO strings (`createdAt: doc.createdAt.toISOString()`). Format them in the component:

```tsx
import { formatDate } from "@/lib/format-date";

{formatDate(item.createdAt)}          // Jun 17, 2026, 10:30 AM
{formatDate(item.createdAt, "date")}  // Jun 17, 2026
```

## 3. The page (Server Component)

The page is a Server Component: it awaits `searchParams`, checks auth, calls the service, and passes the `Pagination<T>` to the table. Only the table's interactive parts are Client Components (they already have `"use client"`). Wrap the data part in `<Suspense>` with a skeleton, like the existing admin pages, because the content waits on the database and the table components call `useSearchParams`.

```tsx
// src/app/(admin)/admin/users/page.tsx
import { Suspense } from "react";
import type { Metadata } from "next";
import { Ban, EllipsisVertical, Eye, Trash2, Users } from "lucide-react";
import { ActionsDropdown } from "@/components/actions-dropdown";
import { TableEmptyRow } from "@/components/table/table-empty-row";
import { TableFilter } from "@/components/table/table-filter";
import { TableFooter } from "@/components/table/table-footer";
import { TableHeader } from "@/components/table/table-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageSkeleton } from "@/components/ui/feedback";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { formatDate } from "@/lib/format-date";
import { getPageAdmin } from "@/lib/page-auth";
import { parseListParams, TABLE_PAGE_SIZES } from "@/lib/pagination";
import { listUsers, USERS_FILTER_KEY } from "@/services/admin/list-users";

export const metadata: Metadata = { title: "Users · MockTalk Admin" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function UsersPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <UsersContent searchParams={searchParams} />
    </Suspense>
  );
}

async function UsersContent({ searchParams }: { searchParams: SearchParams }) {
  await getPageAdmin(); // auth first
  const params = parseListParams(await searchParams, USERS_FILTER_KEY);
  const users = await listUsers(params, "/admin/users");

  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Users</h1>
        <p className="text-sm text-muted-foreground">{users.total} total</p>
      </div>

      <Card className="py-0">
        {/* Only when the data is paginated */}
        <TableFilter
          data={users}
          title="User list"
          globalSearch
          tablePageSizes={TABLE_PAGE_SIZES}
          filterKey={USERS_FILTER_KEY}
          component={null /* optional: an "Add examiner" button */}
        />

        <CardContent className="p-0">
          <Table>
            <TableHeader
              columns={[
                { label: "Name", className: "px-6 py-3" },
                { label: "Email", className: "px-6 py-3" },
                { label: "Created", className: "px-6 py-3" },
                { label: "Action", className: "px-6 py-3 text-end" },
              ]}
            />
            <TableBody>
              {users.data.length === 0 && (
                <TableEmptyRow colSpan={4} icon={Users}>
                  No users found.
                </TableEmptyRow>
              )}

              {users.data.map((user) => (
                <TableRow key={user.id}>
                  <TableCell className="px-6 py-4">{user.name}</TableCell>
                  <TableCell className="px-6 py-4">{user.email}</TableCell>
                  <TableCell className="px-6 py-4 text-muted-foreground">
                    {formatDate(user.createdAt)}
                  </TableCell>
                  <TableCell className="px-6 py-4">
                    <div className="flex items-center justify-end">
                      {/* Use ActionsDropdown when there are three or more actions */}
                      <ActionsDropdown
                        trigger={
                          <Button variant="ghost" size="icon" aria-label="Row actions">
                            <EllipsisVertical />
                          </Button>
                        }
                        routes={[
                          { label: "View", method: "get", route: `/admin/users/${user.id}`, icon: <Eye /> },
                          { label: "Disable", method: "put", route: `/api/admin/users/${user.id}`, icon: <Ban /> },
                          {
                            label: "Delete",
                            method: "delete",
                            route: `/api/admin/users/${user.id}`,
                            icon: <Trash2 />,
                            message: "This deletes the user and all their data.",
                          },
                        ]}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>

        {/* Only when the data is paginated. paginationKey must equal filterKey. */}
        <TableFooter paginationInfo={users} paginationKey={USERS_FILTER_KEY} />
      </Card>
    </>
  );
}
```

Rules for the page:

- `routeUrl` is optional on the table components; they default to the current path. Pass it only when the table is rendered on a different path than it links to.
- An empty list shows `TableEmptyRow`; a failed load is handled by the route's `error.tsx`; loading is the `Suspense` skeleton. Every list has all three states.
- Keep the owner/role check at the top (`getPageUser` / `getPageAdmin`). The service takes `userId` when rows belong to a user and puts it in the query.

## 4. Component rules

**TableFilter** (paginated data only). Props: `data` (the `Pagination<T>`), `title`, `filterKey` (the URL prefix, must match the service and `TableFooter`), `globalSearch` (shows the search box), `tablePageSizes` (use `TABLE_PAGE_SIZES`), `component` (slot for buttons), `Icon`, `routeUrl`.
Behaviour: typing waits 300 ms, then replaces the URL (`replace`, so Back is not spammed). Changing the search or the page size resets to page 1. Other params on the URL (another table's, or a tab) are kept.

**TableHeader**: `columns` is an array of `{ label, className }`. Put `text-end` on the actions column. It has no hooks, so it works in a Server Component.

**TableFooter** (paginated data only). Props: `paginationInfo`, `paginationKey` (equals `filterKey`), `routeUrl`. Shows "Showing 11–20 of 25", first/previous/next/last buttons and a page picker. Moving pages uses `router.push`, so Back goes to the previous page.

**TableEmptyRow**: `colSpan` = number of columns; optional `icon` (a lucide icon).
**TablePanel**: wrap a table in this when it is NOT inside a `Card` with a `TableFilter` (a small embedded table). It adds the border, radius and column gutters.

**ActionsDropdown**: use it when a row has three or more actions (CLAUDE.md, "Pages and components"); two or fewer stay as buttons.
Props: `trigger` (required: the Button or component that opens the menu, with an accessible name) and `routes`. `routes` items: `{ label, method, icon, route?, onClick?, message?, role? }`; `icon` is required.

- `get`: a link to a page (`next/link`).
- `delete`: opens `DeleteModal`, then `DELETE route` through `apiFetch`, then `router.refresh()` so the server page re-queries.
- `put`: calls `PUT route` then refreshes (for simple toggles such as disable and enable).
- `action`: runs `onClick` (open your own dialog, a Server Action, etc.).
- `role: false` hides the item.

The API route behind `delete` and `put` must check auth and ownership itself (hard rule): hiding a menu item is not security.

## 5. Data that is not paginated

Skip `TableFilter` and `TableFooter`. The service returns `Dto[]`, the page prop type is `T[]`, and the rest stays the same (header, empty row, rows, actions). Wrap the table in `TablePanel` if there is no `Card`.

## 6. Tests and checks

- Service: a Vitest test for success (page cut, `total`, `from`/`to`), search, a page beyond the last (clamped), empty list, and ownership (another user's rows never appear).
- Param parsing and URL building are already covered in `tests/pagination.test.ts`; add cases there only if you change the helpers.
- Before saying it is done: `pnpm lint`, `pnpm typecheck`, `pnpm test`, and look at the page in the browser at phone width: the filter bar stacks, the table scrolls sideways inside its card, the footer wraps.

## 7. Existing lists

The current admin lists (`list-users`, `list-costs`, `list-disputes`) use cursor pagination (`limit` + `cursor`). They keep working. When one of them is next touched, move it to this pattern; do not mix both on one page.
