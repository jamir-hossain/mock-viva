# TRACK.md

MockTalk progress tracker. Tick a box (`- [x]`) when the item is finished, merged into `main`, and working in the local Docker setup (see the definition of done in [README.md](../README.md#definition-of-done-for-any-task)). Tasks come from [docs/dev-plan/05-roadmap.md](dev-plan/05-roadmap.md).

**Last updated:** 2026-11-08 (Weeks 1-6 backend and the first UI written, committed and tested; the backend was also run for real on 2026-11-08, see the log below; 11 items verified in that run are ticked, see "How ticking works")

## Verification log

**2026-11-08, real run without Docker.** The built app (`next start`) was run against a real MongoDB 8.2 replica set (an in-memory one from `mongodb-memory-server`, because Docker was not available) and driven with `curl`. Worked: `pnpm db:indexes`; register (duplicate, validation), login (wrong password rejected), `/api/me`; paste, PDF and DOCX uploads (PDF.js runs inside Next), scanned/fake/oversized file errors; ownership 404s; session creation errors and the 10-per-hour rate limit; turns (retry-safe), end (transaction charged exactly the call seconds), safe repeat of `/end`, `after()` evaluation, retry, a call with no answers (report with score 0), expired-call cleanup, stale-session cleanup, cancel, delete; the protected pages redirect when logged out and return 200 when logged in. **Bugs found and fixed:** PDF headings were not detected; the stuck-evaluation timeout failed a cleaned-up call immediately.
**Not verified yet:** the real Claude plan and evaluation prompts, a real Gemini token, any page rendering in a browser, the Docker setup, Postman, `pnpm db:seed`, the logout button.

**How ticking works.** A box is ticked when the item is committed, its automated tests pass, and it has been run for real: either in the local Docker setup, or (until Docker has been run) as the built app against a real MongoDB replica set, as on 2026-11-08. This was agreed on 2026-11-08. Ticked items noted as "not yet run in Docker" must be re-checked after the first `docker compose up --build`. Items left unticked still have something unverified (a real AI key, a browser, or the code is not built).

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
- [x] Create the Next.js + TypeScript project with ESLint and Prettier _(done and committed: `src/app`, Prettier, Vitest; builds and runs; verified in the 2026-11-08 real run, not yet run in Docker)_
- [ ] Create MongoDB Atlas project with `dev` and `prod` databases
- [x] Add the cached database connection (`lib/db.ts`) _(unit-tested; used by the real run against a replica set; now also has `withTransaction`; verified in the 2026-11-08 real run, not yet run in Docker)_
- [ ] Set up GitHub Actions (lint, type check, test) _(`.github/workflows/ci.yml` written; not run on GitHub yet)_
- [ ] Run the app and MongoDB locally with `docker compose up` (hosting is deferred to after the semester)
- [ ] Create Figma wireframes for all pages
- [ ] Set up Tailwind CSS (and shadcn/ui if chosen), app layout, and navigation _(Tailwind, a small set of UI components, public header and the logged-in layout with nav and log out done locally; shadcn/ui not used; no Figma wireframes yet)_
- [ ] Create provider accounts with billing alerts (Google for voice, plus the chosen LLM provider)
- [ ] Collect 3–4 real study materials as test fixtures

### Week 02: Voice spike and design (Milestone M1)

- [x] Mongoose models for all collections _(7 core models; indexes synced and used in the real run; `topicProgress` and `disputes` are optional features, not built; verified in the 2026-11-08 real run, not yet run in Docker)_
- [ ] Shared Zod schemas _(enums, ids, transcript turn in `lib/validation/shared.ts`; per-route schemas come with each route)_
- [ ] Seed script for an admin and a test student _(`pnpm db:seed` written; not run yet)_
- [ ] Static pages from the wireframes, with fake data
- [ ] Voice test page (`/dev/voice-test`) talking to Gemini Live through our token route
- [ ] Bangla voice test completed and results written down
- [ ] 20-minute call test (find connection limits)
- [ ] Resolve the **(verify)** items in [04-voice-and-ai.md](dev-plan/04-voice-and-ai.md)
- [ ] Team decision: keep Gemini Live, switch provider, or reduce scope

### Week 03: Auth and accounts

- [ ] Register, login, and logout (Auth.js, bcrypt) _(register and login verified in the real run, wrong password rejected; the logout button is untested; no rate limit yet, see Follow-ups)_
- [x] `GET` and `PATCH /api/me` _(verified in the real run; `DELETE` is Week 9; verified in the 2026-11-08 real run, not yet run in Docker)_
- [ ] Route protection for app and admin pages, with role checks _(`src/proxy.ts` redirects logged-out visitors and the API returns 401, both verified in the real run; the admin role check is unit-tested only, there are no admin pages yet)_
- [ ] Login and register pages connected to the API _(server actions; pages served and login works through the same Auth.js route in the real run; not clicked through in a browser)_
- [ ] `LlmProvider` interface, `getLlm()`, first LLM adapter, and env startup check _(Claude adapter, `getLlm()`, `lib/env.ts` + `instrumentation.ts` written with mocked-SDK tests; never called against the real API; the other three adapters are Week 11)_
- [ ] First version of the question plan prompt _(`lib/ai/prompts/plan.ts` + `pnpm ai:plan <file>` script written; not yet run against a real model or real fixtures)_

### Week 04: Materials

- [x] Material upload API (PDF, DOCX, pasted text) with size and type limits _(verified in the real run: paste, real PDF and DOCX through PDF.js in Next, scanned/fake/oversized errors; verified in the 2026-11-08 real run, not yet run in Docker)_
- [ ] Text extraction, cleaning, and section splitting _(`unpdf` + `mammoth`; real run found and fixed missed PDF headings; still only tested on small samples, tune on real study material)_
- [x] List, view, edit, and delete material APIs _(verified in the real run, including pagination and 404s; verified in the 2026-11-08 real run, not yet run in Docker)_
- [ ] Upload page, materials list, and material preview pages _(written; pages served 200 for a logged-in user in the real run; not clicked through in a browser)_
- [ ] Question plan prompt tuned for viva and interview, English and Bangla
- [ ] Zod validation and retry for plan output

### Week 05: Sessions and plans

- [ ] Create session API with minute check and rate limit _(rate limit and the 502 + `failed` session path verified in the real run; the success path needs a real LLM key)_
- [x] List, view, cancel, and delete session APIs _(verified in the real run: ownership 404s, cancel twice 409, delete across collections, delete while live 409; verified in the 2026-11-08 real run, not yet run in Docker)_
- [x] Session status rules enforced in the service _(`services/sessions/status.ts`, table-tested, used by start, end, cancel and retry; exercised in the real run; verified in the 2026-11-08 real run, not yet run in Docker)_
- [ ] Monthly usage period reset _(checked on read in `/api/me` and before creating a session; unit-tested; a month rollover was not exercised in the real run)_
- [ ] New session page (materials, mode, language, duration, minutes left) _(written; page served 200; not clicked through in a browser)_
- [ ] Question plan generation connected to session creation _(connected and tested with a fake LLM; a real model has not been called)_
- [ ] Examiner instructions builder _(`lib/ai/prompts/examiner.ts`, expected points left out by default)_
- [ ] Recording consent option on the new session page _(checkbox written; recording itself is Week 8)_
- [ ] Gemini voice token creation on the server _(written from the Gemini docs with a mocked SDK; never called with a real key; whether the browser can read the locked instructions is unverified, so expected points stay out)_

### Week 06: Start, turns, end (Milestone M2)

- [ ] `POST /start`, `POST /turns`, `POST /end` routes _(turns and end verified in the real run: retry-safe saves, usage charged exactly 125 s in a transaction, safe repeat of /end; /start needs a real Gemini key, with an invalid key it correctly returned 502 and left the session ready)_
- [x] Cleanup of expired live sessions _(verified in the real run: expired call ended and evaluated, 25-hour-old ready session cancelled; the real run found and fixed a bug here; verified in the 2026-11-08 real run, not yet run in Docker)_
- [ ] Dashboard with recent sessions and minutes left _(rows now link to the session pages; page served 200; not seen in a browser)_
- [ ] History page with filters _(status filters and "Older sessions" paging; served 200 in the real run; not seen in a browser)_
- [ ] Evaluation service and prompt (score calculated in code) _(no-answers path verified in the real run, AI failure marks the session `failed`; the prompt itself has not run against a real model or been compared with team judgment)_

### Week 07: Live call screen, part 1

- [ ] Postman collection for all routes _(`docs/postman/`; covers every route built so far; never imported into Postman and run)_
- [ ] Live call page layout (status, countdown, captions, mute, end, mic permission)
- [ ] Browser voice client (connect, mic streaming, playback, interruptions, captions)

### Week 08: Live call screen, part 2

- [ ] Evaluation runs after the call ends, with failure status and retry _(`after()` trigger, `failed` status and the retry route verified in the real run, including the AI-failure path; the success path needs a real key)_
- [ ] Call page connected to the voice client
- [ ] Transcript batching and retry queue
- [ ] One-minute warning and automatic end at zero
- [ ] Reconnect and session resumption (if needed)
- [ ] OpenAI Realtime voice adapter (`VOICE_PROVIDER=openai`)
- [ ] Cloudflare R2 buckets and recording upload, complete, and playback routes
- [ ] Call recording in the browser (mic + examiner audio) and upload after the call

### Week 09: Reports

- [ ] Report API (returns "evaluating" until ready) _(200 report and 409 with `fields.status` verified in the real run; the 202 polling response was not observed live)_
- [ ] Account deletion with full data removal
- [ ] Report page (score, summary, per-question results, transcript) _(score, summary, strengths, per-question cards, polling and retry written; the API serves it, but it has not been seen in a browser; no transcript or audio player yet and the report API does not return the transcript)_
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

## Follow-ups

Tasks found along the way (not questions). Tick when done.

- [ ] Add a rate limit to login and register (security checklist; also protects the AI cost)
- [ ] Check section splitting on 3-4 real study materials and tune it (headings are heuristic)
- [ ] DOCX/PDF decompression-bomb limits (the 4 MB cap is on the compressed upload only)
- [ ] Delete the recording's file in Cloudflare R2 inside `deleteSession` (TODO in the code; Week 8, when recordings exist)
- [ ] Run the evaluation prompt on 3 hand-written transcripts and compare with team judgment (Week 6 task for track C)
- [ ] Pages have no automated tests yet (Vitest runs in Node; the Playwright smoke test is Week 11)
- [ ] Session detail page says the call cannot start yet for `ready` sessions, until the live call screen exists (Weeks 7-8)
- [ ] Run `docker compose up --build` once, then `pnpm db:indexes` and `pnpm db:seed`, and re-check the items ticked "not yet run in Docker"
- [ ] Import `docs/postman/` into Postman and run the whole flow

## Open Questions

Tick when answered, and write the answer next to it.

- [ ] Team size: the course allows 2 members, the proposal lists 3. Confirm with the instructor.
- [ ] `next-auth` is still `5.0.0-beta.32`; confirm the team accepts a beta of Auth.js v5
- [ ] Env check: production stops on a bad config but development only warns, and the LLM keys are checked on first use. Confirm the team is happy with that.
- [ ] _(future SaaS phase)_ Is the Stripe account owner in a country Stripe supports?
- [ ] _(future SaaS phase)_ Final plan prices and limits, yearly billing, free trial, refund policy, tax handling, failed-payment grace period
- [ ] _(future SaaS phase)_ Hosting choice after the semester: VPS with a domain or Vercel
- [ ] Late submission: the deadline was 06 Nov 2026. Confirm the proposal is still accepted.
- [ ] Is Bangla quality better on Gemini Live or OpenAI Realtime? (week 2 test; decides the default `VOICE_PROVIDER`)
- [ ] Can one Gemini Live call last 20 minutes, or is session resumption needed? (week 2)
- [ ] Can the voice token keep the examiner instructions hidden from the browser?
- [ ] Is the name "MockTalk" already used by another product?
- [ ] Cloudflare R2 free tier, limits, and CORS setup checked
- [ ] Root README is the plan index; where does the project setup README go? (decide by week 13)
