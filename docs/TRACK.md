# TRACK.md

MockTalk progress tracker. Tick a box (`- [x]`) when the item is finished, merged into `main`, and working in the local Docker setup (see the definition of done in [README.md](../README.md#definition-of-done-for-any-task)). Tasks come from [docs/dev-plan/05-roadmap.md](dev-plan/05-roadmap.md).

**Last updated:** 2026-11-07 (Week 01 code written locally; nothing merged or deployed yet, so no Week 01 box is ticked)

## My Current Progress

### Pre-project: Planning documents

- [x] Choose the project idea (viva + interview practice with live voice)
- [x] Choose the app name (MockTalk)
- [x] Write the project proposal ([docs/ProjectProposal.md](ProjectProposal.md))
- [ ] Export the proposal to PDF, check 4–10 pages, name it `ID1_ID2_ProjectProposal.pdf`, and submit
- [x] Write the development plan ([docs/dev-plan/](dev-plan/))
- [x] Add `CLAUDE.md` and `TRACK.md`

### Week 01: Setup (Milestone M0)

- [ ] Assign track owners A, B, C in [README.md](../README.md#team-roles)
- [ ] Create the Next.js + TypeScript project with ESLint and Prettier _(done locally: moved to `src/app`, Prettier, Vitest added; needs merge)_
- [ ] Create MongoDB Atlas project with `dev` and `prod` databases
- [ ] Add the cached database connection (`lib/db.ts`) _(written with unit tests; needs PR merge and a real Atlas check)_
- [ ] Set up GitHub Actions (lint, type check, test) _(`.github/workflows/ci.yml` written; not run on GitHub yet)_
- [ ] Run the app and MongoDB locally with `docker compose up` (hosting is deferred to after the semester)
- [ ] Create Figma wireframes for all pages
- [ ] Set up Tailwind CSS (and shadcn/ui if chosen), app layout, and navigation _(Tailwind, a small set of UI components, public header and the logged-in layout with nav and log out done locally; shadcn/ui not used; no Figma wireframes yet)_
- [ ] Create provider accounts with billing alerts (Google for voice, plus the chosen LLM provider)
- [ ] Collect 3–4 real study materials as test fixtures

### Week 02: Voice spike and design (Milestone M1)

- [ ] Mongoose models for all collections _(7 core models written with schema tests; `topicProgress` and `disputes` are optional features, not built; not yet checked against a real Atlas database)_
- [ ] Shared Zod schemas _(enums, ids, transcript turn in `lib/validation/shared.ts`; per-route schemas come with each route)_
- [ ] Seed script for an admin and a test student _(`pnpm db:seed` written; not run against Atlas yet)_
- [ ] Static pages from the wireframes, with fake data
- [ ] Voice test page (`/dev/voice-test`) talking to Gemini Live through our token route
- [ ] Bangla voice test completed and results written down
- [ ] 20-minute call test (find connection limits)
- [ ] Resolve the **(verify)** items in [04-voice-and-ai.md](dev-plan/04-voice-and-ai.md)
- [ ] Team decision: keep Gemini Live, switch provider, or reduce scope

### Week 03: Auth and accounts

- [ ] Register, login, and logout (Auth.js, bcrypt) _(register API, Credentials login, JWT sessions written with tests; not checked against a real database; no rate limit yet)_
- [ ] `GET` and `PATCH /api/me` _(written with tests; `DELETE` is Week 9)_
- [ ] Route protection for app and admin pages, with role checks _(`src/proxy.ts` plus `requireUser`/`requireAdmin`, unit-tested; proxy redirect not exercised in a running app)_
- [ ] Login and register pages connected to the API _(written as server actions calling the register service and Auth.js; served correctly by `next start`, but no one has logged in through the browser yet)_
- [ ] `LlmProvider` interface, `getLlm()`, first LLM adapter, and env startup check _(Claude adapter, `getLlm()`, `lib/env.ts` + `instrumentation.ts` written with mocked-SDK tests; never called against the real API; the other three adapters are Week 11)_
- [ ] First version of the question plan prompt _(`lib/ai/prompts/plan.ts` + `pnpm ai:plan <file>` script written; not yet run against a real model or real fixtures)_

### Week 04: Materials

- [ ] Material upload API (PDF, DOCX, pasted text) with size and type limits _(written; tests use mocked models; not run in a live Next server or against a real database)_
- [ ] Text extraction, cleaning, and section splitting _(`unpdf` + `mammoth`; tested on real sample PDF, DOCX and scanned PDF; heuristics not yet tuned on real study material)_
- [ ] List, view, edit, and delete material APIs _(written with 401/404/400 tests; mocked models only)_
- [ ] Upload page, materials list, and material preview pages _(written: file or pasted text, list with delete, editable text; builds and redirects correctly, not clicked through in a browser)_
- [ ] Question plan prompt tuned for viva and interview, English and Bangla
- [ ] Zod validation and retry for plan output

### Week 05: Sessions and plans

- [ ] Create session API with minute check and rate limit _(written, 10 per hour counted from the database; mocked-model tests only)_
- [ ] List, view, cancel, and delete session APIs _(written with ownership and 409 tests; deleting a live or evaluating session is refused)_
- [ ] Session status rules enforced in the service _(`services/sessions/status.ts`, table-tested; the start, end and evaluate routes will use it in Week 6)_
- [ ] Monthly usage period reset _(checked on read in `/api/me` and before creating a session; unit-tested)_
- [ ] New session page (materials, mode, language, duration, minutes left)
- [ ] Question plan generation connected to session creation _(tested with a fake LLM; not run against a real model)_
- [ ] Examiner instructions builder _(`lib/ai/prompts/examiner.ts`, expected points left out by default)_
- [ ] Recording consent option on the new session page
- [ ] Gemini voice token creation on the server _(written from the Gemini docs with a mocked SDK; never called with a real key; whether the browser can read the locked instructions is unverified, so expected points stay out)_

### Week 06: Start, turns, end (Milestone M2)

- [ ] `POST /start`, `POST /turns`, `POST /end` routes _(written; mocked tests for success, 401, 400, 404, 409, 402 and races; never run against a real Mongo replica set, Gemini or a browser)_
- [ ] Cleanup of expired live sessions _(lazy, run at the start of `GET /api/sessions` and `GET /api/sessions/{id}`; also closes stale planning/ready and stuck evaluating sessions)_
- [ ] Dashboard with recent sessions and minutes left _(minutes left and a recent list are shown; rows do not link anywhere until the session pages exist)_
- [ ] History page with filters
- [ ] Evaluation service and prompt (score calculated in code) _(written and tested with a fake LLM; not yet compared with team judgment on hand-written transcripts, which the roadmap asks for)_

### Week 07: Live call screen, part 1

- [ ] Postman collection for all routes _(`docs/postman/`: collection + local environment, covers every route built so far; never imported into Postman and run)_
- [ ] Live call page layout (status, countdown, captions, mute, end, mic permission)
- [ ] Browser voice client (connect, mic streaming, playback, interruptions, captions)

### Week 08: Live call screen, part 2

- [ ] Evaluation runs after the call ends, with failure status and retry _(`after()` trigger, `failed` status and the `POST /evaluate` retry route written; mocked tests only)_
- [ ] Call page connected to the voice client
- [ ] Transcript batching and retry queue
- [ ] One-minute warning and automatic end at zero
- [ ] Reconnect and session resumption (if needed)
- [ ] OpenAI Realtime voice adapter (`VOICE_PROVIDER=openai`)
- [ ] Cloudflare R2 buckets and recording upload, complete, and playback routes
- [ ] Call recording in the browser (mic + examiner audio) and upload after the call

### Week 09: Reports

- [ ] Report API (returns "evaluating" until ready) _(`GET /api/sessions/{id}/report` written with mocked tests)_
- [ ] Account deletion with full data removal
- [ ] Report page (score, summary, per-question results, transcript)
- [ ] Evaluation prompt tuned on real call transcripts
- [ ] Audio player for the recording on the report page
- [ ] Recording files deleted with sessions and accounts

### Week 10: Admin and full flow (Milestone M3)

- [ ] Admin APIs (users, allowance, disable, usage summary)
- [ ] Admin dashboard UI
- [ ] Loading, empty, and error states across the app
- [ ] Usage and cost logging per session
- [ ] Real cost of 10 calls measured
- [ ] Full flow demo by someone outside the team

### Week 11: Testing

- [ ] Remaining LLM adapters (Claude, OpenAI, Gemini, OpenRouter) tested with the prompt fixtures
- [ ] API tests for auth, ownership, and status rules
- [ ] Security checklist completed
- [ ] Responsive and accessibility pass
- [ ] Playwright smoke test
- [ ] Device and network test matrix completed
- [ ] Usability test with at least 5 classmates

### Week 12: Fixing (Milestone M4)

- [ ] Bugs from week 11 fixed
- [ ] MVP feature freeze
- [ ] Known-issues list written

### Week 13: Release

- [ ] Demo environment on the presenting laptop (clean database, keys, demo account)
- [ ] Written instructions to start the demo from scratch
- [ ] Instructor demo account created
- [ ] Landing page with privacy note
- [ ] Project README with setup steps

### Week 14: Demo (Milestone M5)

- [ ] Final report and slides
- [ ] Demo rehearsed twice on the presenting laptop
- [ ] Backup demo video recorded

### FUTURE, not this semester: subscriptions and billing (Stripe; see [07-subscriptions-and-billing.md](dev-plan/07-subscriptions-and-billing.md))

- [ ] Week 5: `plans.ts` and `getEntitlements()` used by session and material checks
- [ ] Week 9: account deletion cancels the Stripe subscription
- [ ] Week 10: Stripe test products and prices, `lib/billing/stripe.ts`, billing data on users
- [ ] Week 10: `POST /api/billing/checkout`, `POST /api/billing/portal`, `GET /api/billing`
- [ ] Week 10: `POST /api/webhooks/stripe` (signature, idempotency, sync from Stripe)
- [ ] Week 10: pricing page, billing page, upgrade prompts, past-due banner
- [ ] Week 11: billing tests and Stripe CLI end-to-end pass in test mode
- [ ] Week 12: decision gate for an evaluation job queue
- [ ] Week 13: live Stripe account, live keys and webhook, legal pages, Vercel Pro, Atlas backups
- [ ] Plan retention cleanup for recordings

## MVP Features

Tick when the feature is complete end to end.

- [ ] 01: User Registration and Login
- [ ] 02: Study Material Upload
- [ ] 03: Mode Selection (Viva and Interview)
- [ ] 04: Question Plan Generation
- [ ] 05: Live Voice Conversation
- [ ] 06: Session Duration and Timer
- [ ] 07: Language Selection (English and Bangla)
- [ ] 08: Live Captions
- [ ] 09: Post-Call Report
- [ ] 10: Session History
- [ ] 11: Conversation Recording and Playback

## Optional Features

- [ ] 01: Speaking Metrics
- [ ] 02: Examiner Personas
- [ ] 03: Progress Charts
- [ ] 04: Weak-Topic Review
- [ ] 05: Score Dispute Button
- [ ] 06: Downloadable PDF Report
- [ ] 07: Usage Credits (beyond the MVP minute limit)

## Open Questions

Tick when answered, and write the answer next to it.

- [ ] Team size: the course allows 2 members, the proposal lists 3. Confirm with the instructor.
- [ ] Rate limits on register and login (security checklist; not built yet)
- [ ] `next-auth` is still `5.0.0-beta.32`; confirm the team accepts a beta of Auth.js v5
- [ ] Env check: production stops on a bad config but development only warns, and the LLM keys are checked on first use. Confirm the team is happy with that.
- [ ] Section splitting is heuristic (numbered, markdown, ALL-CAPS headings); check it on 3-4 real study materials and tune
- [ ] DOCX/PDF decompression-bomb limits (the 4 MB cap is on the compressed upload only)
- [ ] _(future SaaS phase)_ Is the Stripe account owner in a country Stripe supports?
- [ ] _(future SaaS phase)_ Final plan prices and limits, yearly billing, free trial, refund policy, tax handling, failed-payment grace period
- [ ] _(future SaaS phase)_ Hosting choice after the semester: VPS with a domain or Vercel
- [ ] Week 6: cancel `planning`/`ready` sessions older than 24 hours and delete the R2 file in `deleteSession` (TODO in the code)
- [ ] Run the evaluation prompt on 3 hand-written transcripts and compare with team judgment (Week 6 task for track C)
- [ ] Pages have no automated tests yet (Vitest runs in Node; the Playwright smoke test is Week 11)
- [ ] Add a rate limit to login and register (still open)
- [ ] Late submission: the deadline was 06 Nov 2026. Confirm the proposal is still accepted.
- [ ] Is Bangla quality better on Gemini Live or OpenAI Realtime? (week 2 test; decides the default `VOICE_PROVIDER`)
- [ ] Can one Gemini Live call last 20 minutes, or is session resumption needed? (week 2)
- [ ] Can the voice token keep the examiner instructions hidden from the browser?
- [ ] Is the name "MockTalk" already used by another product?
- [ ] Cloudflare R2 free tier, limits, and CORS setup checked
- [ ] Root README is the plan index; where does the project setup README go? (decide by week 13)
