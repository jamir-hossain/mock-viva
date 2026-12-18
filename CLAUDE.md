Guidance for AI coding assistants (and humans) working in this repository. Read this first, then the relevant plan file.

## Project

**MockTalk**: students upload study material (PDF, DOCX, text), start a timed live voice call (5, 10, or 20 minutes) with an AI examiner in English or Bangla, and get a scored report afterwards. Modes: **viva** and **interview**.

| Read this                                                                                | For                                                                                          |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| [docs/ProjectProposal.md](docs/ProjectProposal.md)                                       | What we promised (scope, features, requirements). Do not add scope beyond it without asking. |
| [README.md](README.md)                                                                   | Key decisions, team tracks, milestones, definition of done                                   |
| [docs/dev-plan/01-architecture.md](docs/dev-plan/01-architecture.md)                     | Components, live-call sequence, folder structure, `VoiceProvider` interface, env vars        |
| [docs/dev-plan/02-data-model.md](docs/dev-plan/02-data-model.md)                         | Collections, fields, indexes, session status machine                                         |
| [docs/dev-plan/03-api-spec.md](docs/dev-plan/03-api-spec.md)                             | Every route, its rules and error codes                                                       |
| [docs/dev-plan/04-voice-and-ai.md](docs/dev-plan/04-voice-and-ai.md)                     | Prompts, JSON output shapes, call lifecycle, cost controls                                   |
| [docs/dev-plan/05-roadmap.md](docs/dev-plan/05-roadmap.md)                               | Week-by-week tasks and the cut list                                                          |
| [docs/dev-plan/06-quality-and-deployment.md](docs/dev-plan/06-quality-and-deployment.md) | Testing, security checklist, deployment                                                      |
<!-- | [docs/dev-plan/07-subscriptions-and-billing.md](docs/dev-plan/07-subscriptions-and-billing.md) | **Future SaaS phase, not built now:** plans, Stripe, entitlements, webhooks | -->
| [TRACK.md](docs/TRACK.md)                                                                | Progress checklist. **Update it after every work session.**                                  |

## Stack

Next.js (App Router) + TypeScript, Tailwind CSS, MongoDB (local Docker; Atlas optional) + Mongoose, Auth.js (credentials), Zod, selectable AI providers (voice: Gemini Live or OpenAI Realtime; text: Claude, OpenAI, Gemini, or OpenRouter), Cloudflare R2 (audio recordings), Vitest, Playwright, Docker Compose (local demo). Later, as a SaaS: Stripe and a VPS or Vercel (see 07).

## Commands

The app is scaffolded (pnpm only). `dev`, `lint`, `typecheck`, `test`, `format`, `e2e`, `e2e:ai`, `dev:mock-s3`, `ai:plan`, `ai:eval`, `db:indexes`, `db:fresh`, and `db:seed` exist.

```bash
pnpm dev            # local dev server (host)
docker compose up   # MongoDB + dev server in Docker (app on :3000)
docker compose up -d mongo  # MongoDB only, app runs on the host
pnpm format         # Prettier
pnpm lint           # ESLint
pnpm typecheck      # tsc --noEmit
pnpm test               # Vitest (unit + API)
pnpm e2e            # Playwright browser tests (the app and database must be running; E2E_BASE_URL if not :3000)
pnpm e2e:ai         # the real-AI call test (costs a few cents; needs real keys in .env.local; E2E_FAKE_MIC_WAV=file.wav makes the "student" speak; E2E_RECORDING=1 also records, needs R2 or dev:mock-s3)
pnpm dev:mock-s3    # local stand-in for R2 (tests only; no credentials, no signature checks)
pnpm ai:plan <file> # try the question-plan prompt on a real model
pnpm ai:eval <json> # try the evaluation prompt on a transcript
pnpm db:indexes     # sync MongoDB indexes (reads .env.local)
pnpm db:fresh       # DELETE the local database, recreate collections and indexes (add --seed to also seed; like migrate:fresh)
pnpm db:seed        # run the seeders in src/seeders/ (owner + test student; local database only)
```

Before saying a task is finished, run `lint`, `typecheck`, and `test`, and report the real result.

## Hard rules

Rules 1–6 were removed from this file. The numbers 7–9 are kept because code comments cite them ("CLAUDE.md rule 9").

1. **Use Context7 MCP for up-to-date documentation.** Before writing code that uses a library, framework, SDK, or service API, fetch current docs with Context7 (`resolve-library-id`, then `query-docs`, one topic per query). Never guess model names, options, limits, or prices; resolve **(verify)** items in the plan from the docs. If Context7 is unavailable, use the official docs and say so.
2. **Delegate long-running work to a background sub-agent and keep working.** Hand off long, self-contained parts (wide searches, full test runs, doc research, many similar files) with a complete prompt. The main session continues the other parts of the request, then checks and integrates the sub-agent's result when it reports back. Don't delegate small tasks, don't let both edit the same files, and don't treat the result as verified before checking it.
3. **Use a database transaction when one operation writes more than one document.** Writes that must succeed or fail together (for example ending a session and adding the usage, saving a Stripe event and updating the subscription, deleting an account's data) go inside `mongoose.connection.transaction()`. A single-document write is already atomic, so don't wrap it. Never call an external service (AI, Stripe, R2, email) inside a transaction. Transactions need a MongoDB replica set: Atlas is one, and the local Docker MongoDB must run as a single-node replica set.

## Skills

Project skills live in `.claude/skills/`. Use them when their description matches the task.

- **`next-best-practices`**: use before writing or changing any Next.js code (file conventions, Server/Client Component boundaries, async `params` and `searchParams`, data fetching, route handlers, metadata, error handling). It works together with the "This is NOT the Next.js you know" note at the end of this file.
- **`data-list`**: every list or table page follows it (service, `Pagination<T>`, `components/table/`).

## Folder layout

```
src/
  app/            # pages and route handlers only; keep them thin
    api/          # route handlers (see 03-api-spec.md)
  components/     # components shared by two or more pages (UI only, no data access)
                  # page-specific ones live in that page's partials/ folder (see "Pages and components")
  lib/
    db/           # connection.ts (cached Mongoose connection, withTransaction), assert-local-database.ts (guard for db:seed and db:fresh); import both from "@/lib/db"
    auth.ts       # Auth.js config and helpers
    errors.ts     # ApiError + toErrorResponse()
    validation/   # Zod schemas shared by client and server
    ai/           # getLlm(), providers/, prompts/, output schemas
    voice/        # VoiceProvider types and provider folders
    storage.ts    # Cloudflare R2: signed upload and playback URLs, delete
  models/         # Mongoose models
  types/          # global types, no imports needed (see "Types")
  services/       # business logic (materials, planning, sessions, evaluation, usage)
  commands/       # commands you run with pnpm: db-indexes, db-fresh, db-seed, ai-plan, ai-eval, dev-mock-s3 (file name = command name)
  seeders/        # seed data: index.ts lists the seeders, users.ts holds the demo users
tests/            # Vitest; fixtures in tests/fixtures/; Playwright browser tests in tests/e2e/
```

## Critical Patterns

These show the intended shape. Check current Next.js, Auth.js, and Mongoose docs (Context7) for exact APIs before copying.

### Use Service Functions for Business Logic

Route handlers only authenticate, validate, call one service function, and return the result. All business logic lives in services.

```ts
// Zod schema defines the input shape (shared by client and server)
// src/lib/validation/materials.ts
export const updateMaterialSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  text: z.string().min(1).max(200_000).optional(),
});
export type UpdateMaterialInput = z.infer<typeof updateMaterialSchema>;
```

```ts
// ✅ Correct: dedicated service function taking typed input
// src/services/materials/update-material.ts
export async function updateMaterial(
  userId: string,
  materialId: string,
  input: UpdateMaterialInput,
): Promise<MaterialDto> {
  await connectDb();
  const material = await Material.findOne({ _id: materialId, userId });
  if (!material) throw new ApiError(404, "NOT_FOUND", "Material not found");

  if (input.title) material.title = input.title;
  if (input.text) {
    material.text = input.text;
    material.sections = splitIntoSections(input.text);
  }

  await material.save();
  return toMaterialDto(material);
}
```

```ts
// Route handler uses the service
// src/app/api/materials/[id]/route.ts
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const input = updateMaterialSchema.parse(await req.json());

    return Response.json(await updateMaterial(user.id, id, input));
  } catch (err) {
    return toErrorResponse(err);
  }
}
```

```ts
// ❌ Wrong: business logic and database calls inside the route handler
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const body = await req.json(); // not validated
  await connectDb();
  const material = await Material.findById((await params).id);
  material.title = body.title; // no ownership check, no DTO
  material.sections = body.text.split("\n\n");
  await material.save();
  return Response.json(material); // leaks the raw Mongoose document
}
```

- Name services with verbs: `updateMaterial`, `createSession`, `endSession`, `evaluateSession`
- Location: `src/services/{context}/`
  - e.g. `src/services/materials/update-material.ts`
- Pair each service with a Zod schema and inferred type (`updateMaterialSchema`, `UpdateMaterialInput`) in `src/lib/validation/{context}.ts`, so inputs are explicit and typed
- Services return DTOs (`toMaterialDto`), never raw Mongoose documents

---

### Put Ownership in the Query

Check ownership inside the database query, so another user's document is simply "not found".

```ts
// ✅ Correct: ownership is part of the query, returns 404 for other users
const session = await Session.findOne({ _id: sessionId, userId });
if (!session) throw new ApiError(404, "NOT_FOUND", "Session not found");
```

```ts
// ❌ Wrong: loads any user's document, then compares (easy to forget, reveals that the ID exists)
const session = await Session.findById(sessionId);
if (session.userId.toString() !== userId)
  throw new ApiError(403, "FORBIDDEN", "Not yours");
```

---

### Use a Transaction for Multi-Document Writes

`connection.transaction()` commits when the callback finishes, aborts if it throws, and retries transient errors. Pass `{ session }` to **every** read and write inside it, otherwise that operation runs outside the transaction.

```ts
// ✅ Correct: both writes succeed or neither does
// src/services/sessions/end-session.ts
await mongoose.connection.transaction(async (session) => {
  const ended = await Session.findOneAndUpdate(
    { _id: sessionId, userId, status: "live" },
    { status: "evaluating", endedAt, secondsUsed },
    { session, new: true },
  );
  if (!ended) throw new ApiError(409, "INVALID_STATUS", "Session is not live");

  await User.updateOne(
    { _id: userId },
    { $inc: { secondsUsedThisPeriod: secondsUsed } },
    { session },
  );
});
```

```ts
// ❌ Wrong: if the second write fails, the session is ended but the usage is never counted
await Session.updateOne({ _id: sessionId }, { status: "evaluating", endedAt });
await User.updateOne({ _id: userId }, { $inc: { secondsUsedThisPeriod: secondsUsed } });
```

- The callback can run more than once (retries), so keep side effects out of it: no AI, Stripe, R2, or email calls, and no logging of "done". Do those before or after the transaction.
- Keep it short: only the database writes that belong together.
- Let errors propagate. Catching one inside the callback commits a half-finished change.
- Use an atomic update (`$inc`, a status filter in the query) instead of read-then-write, so two requests cannot both pass the same check.

---

### Avoid Deeply Nested If-Else Statements

Avoid deeply nested `if` blocks (3+ levels). Use early returns to flatten the code.

```ts
// ✅ Correct: early returns
export async function startSession(userId: string, sessionId: string) {
  const session = await getOwnedSession(userId, sessionId);

  if (session.status !== "ready") {
    throw new ApiError(409, "INVALID_STATUS", "Session cannot be started");
  }

  if (!(await hasMinutesFor(userId, session.durationSec))) {
    throw new ApiError(402, "NO_MINUTES_LEFT", "Not enough minutes left");
  }

  return beginLiveCall(session);
}
```

```ts
// ❌ Wrong: deep nesting
export async function startSession(userId: string, sessionId: string) {
  const session = await getOwnedSession(userId, sessionId);
  if (session.status === "ready") {
    if (await hasMinutesFor(userId, session.durationSec)) {
      if (session.materialIds.length > 0) {
        // 3+ levels deep - unacceptable
      }
    }
  }
}
```

**Tips for flattening nested code:**

- Use early returns (or `throw`) to exit as soon as possible
- Extract complex conditions into well-named boolean variables or helper functions (`hasMinutesFor`)
- Move nested logic into separate small functions
- Check the most specific or exceptional cases first

---

## Models and AI

- Models: one file per model, `timestamps: true`, indexes in the schema. Return plain DTOs; never return `passwordHash`.
- AI: make every text AI call through `getLlm()` (`src/lib/ai/llm.ts`) and every voice call through `getVoiceProvider()`; never import a provider SDK elsewhere. Voice providers: `gemini`, `openai`. Text providers: `claude`, `openai`, `gemini`, `openrouter`, chosen in `.env`; prompts live in `src/lib/ai/prompts/`; calculate `overallScore` in code. Tests use fake AI and voice providers, never real ones.

## Types

Shared types are **global**: declare them once in `src/types/` and use them anywhere without an import (same approach as the know-desk project). The folder is already part of `tsconfig.json` (`**/*.ts`), so nothing needs registering.

```
src/types/
  index.d.ts          # app-wide types: AppShared, Appearance, small shared shapes
  pagination.d.ts     # Pagination<T>, TableCommon (used by every list, see the data-list skill)
  next-auth.d.ts      # library augmentation (this one needs imports, so it is a module file)
  models/             # one file per collection: the DTO the API sends to the browser
    material.d.ts     #   interface MaterialDto, MaterialKind
    session.d.ts      #   interface SessionDto, SessionStatus
    user.d.ts
  pages/              # types used by one page only (props, view modes, form state)
    history.d.ts
```

Rules:

- No top-level `import` or `export` in `src/types/*.d.ts`, or the types stop being global. For a library type, write `import("zod").infer<...>` inline.
- `models/` types are DTOs (never the Mongoose document): named `XxxDto`, `id: string`, ISO date strings, extend `TableCommon`.
- Global names must be unique and must not clash with DOM types (`Event`, `File`); the `Dto` suffix avoids it.
- Input types stay next to their Zod schema (`z.infer`) and are imported normally.
- Never copy a type into a component: add it in `src/types/`. Move an old `export type XxxDto` there when you touch it.

```ts
// src/types/models/material.d.ts  (no import, no export)
type MaterialKind = "text" | "pdf" | "docx";

interface MaterialDto extends TableCommon {
  title: string;
  kind: MaterialKind;
  sectionCount: number;
}
```

```tsx
// src/app/(app)/materials/partials/materials-table.tsx  (uses the types with no import)
export function MaterialsTable({ materials }: { materials: Pagination<MaterialDto> }) {
  return materials.data.map((m) => <p key={m.id}>{m.title}</p>);
}
```

## Pages and components

### Page-specific components live in `partials/`

Every page keeps its own components in a `partials/` folder next to its `page.tsx`. The folder is required as soon as the page has one component (forms, buttons with state, tables, charts...). A page with no components has no `partials/` folder. A component used by two or more pages goes to `src/components/` instead.

```
src/app/(app)/sessions/[id]/
  page.tsx                          # server component: auth, data, layout
  partials/
    dispute-form.tsx                # components used only by this page
    report-view.tsx
    session-actions.tsx
```

- `page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx`, `not-found.tsx` and `route.ts` stay in the route folder; everything else the page renders goes in `partials/`.
- Import with `./partials/name` from the page and `./name` between partials.

### Pages below another page show breadcrumbs

A page that sits under another page (a session under History, a material under Materials) renders `Breadcrumbs` (`src/components/breadcrumbs.tsx`) at the top of the page and has no separate back button. The last item is the current page and has no `href`. The trail appears in the fixed shell header on every screen size (next to the sidebar button, or the menu button for the owner on phones). Pages that are themselves a menu item (Home, History, Materials) do not need one: the header shows the menu item's name by itself.

```tsx
<Breadcrumbs
  breadcrumbs={[{ title: "History", href: "/history" }, { title: sessionTitle }]}
/>
```

### Use shadcn components for UI controls

Build UI from the shadcn components in `src/components/ui/`, used directly. Do not write your own wrapper around a shadcn component (no `Input`/`Select` helpers with a built-in label), and `src/components/ui/` holds only shadcn files (plus our own `feedback.tsx` and `link-button.tsx`). A form field is shadcn `Field` + `FieldLabel` + a control (`Input`, `Textarea`, `Select`) + `FieldDescription` / `FieldError`. A dropdown is the shadcn `Select`: never a native `<select>`. Every other control is shadcn too: `Checkbox`, `RadioGroup` + `RadioGroupItem` (choice cards: `FieldLabel` around a horizontal `Field`), `Input type="file"`, `Button` for every clickable action. No native `<input>`, `<button>` or `<label>` (hidden inputs and `<audio>` excepted). If a component you need is not installed, install it first with `pnpm dlx shadcn@latest add <name>` (for example `checkbox`, `radio-group`); do not hand-roll a copy.

```tsx
<Field>
  <FieldLabel htmlFor="language">Language</FieldLabel>
  <Select items={LANGUAGES} name="language" defaultValue="en">
    <SelectTrigger id="language" className="w-full">
      <SelectValue />
    </SelectTrigger>
    <SelectContent>
      {LANGUAGES.map((o) => (
        <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
      ))}
    </SelectContent>
  </Select>
  <FieldError>{errors.language}</FieldError>
</Field>
```

### Use the common components for deletes, actions and long selects

Shared components are in `src/components/`. Do not build your own version, and never use `window.confirm` for a delete.

**01. Every delete uses `DeleteModal`** (`src/components/delete-modal.tsx`), used directly where the delete is needed: do not wrap it in another component (no `DeleteXxxButton`). Pass the API route that handles `DELETE`, a message saying what is removed, and the element that opens it. It deletes, then refreshes the page, or goes to `redirectTo`; errors show inside the dialog.

```tsx
<DeleteModal
  routePath={`/api/materials/${id}`}
  redirectTo="/materials"            // omit it to just refresh the page
  message={`Delete "${title}"? Past sessions keep working.`}
  actionComponent={<Button variant="destructive">Delete</Button>}
/>
```

**02. More than two action elements means `ActionsDropdown`** (`src/components/actions-dropdown.tsx`). If a row, card, header or section would show three or more buttons or links, group them in one "⋮" menu. Two or fewer stay as buttons. A `delete` item opens `DeleteModal` for you.

```tsx
<ActionsDropdown
  trigger={
    <Button variant="ghost" size="icon" aria-label="Row actions">
      <EllipsisVertical />
    </Button>
  }
  routes={[
    { label: "View", method: "get", route: `/admin/users/${id}`, icon: <Eye /> },          // a page link
    { label: "Disable", method: "put", route: `/api/admin/users/${id}`, icon: <Ban /> },   // calls the API, then refreshes
    { label: "Edit", method: "action", onClick: () => setEditing(true), icon: <Pencil /> }, // runs your function
    { label: "Delete", method: "delete", route: `/api/admin/users/${id}`, icon: <Trash2 />, message: "Delete this user?" },
  ]}
/>
```

`trigger` is required: pass the element that opens the menu (a `Button` or any component with an accessible name); it becomes the trigger itself. Every route needs an `icon`. `role: false` on a route hides it.

**03. A form field with many choices uses `Combobox`** (`src/components/combobox.tsx`), a dropdown with search. Do not use the shadcn dropdown or a native `<select>` for it. As a rule of thumb: more than about ten items, or a list that can grow (models, countries, users, materials). A short fixed list (mode, language, length) can stay a `Select` or a segmented control. `name` makes it submit inside a normal `<form>`.

```tsx
<Combobox
  name="model"
  data={models.map((m) => ({ label: m.title, value: m.id }))}
  defaultValue={current}
  placeholder="Select a model"
  onSelect={(option) => setModel(option.value)}
/>
```

## Testing

Each new service function and route gets tests for success and its error cases (401, 404, 400, 409 where relevant). A service that uses a transaction also gets a test showing that an error in a later write aborts it (mock `mongoose.connection.transaction` to run the callback and rethrow its error).

## Git

Commit only when asked. Never push or open pull requests without the team's approval.

## Tracking work

After each work session, update [TRACK.md](docs/TRACK.md): tick (`- [x]`) only items that are fully done (merged, tests passing, working in the local Docker setup), add newly found tasks and questions as unchecked items, and update **Last updated**. Never tick an unfinished item.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
