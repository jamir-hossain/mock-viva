# 05. Roadmap

A 14-week plan in three parallel tracks: **A** (backend and data), **B** (frontend and UX), **C** (voice and AI). Each week lists the tasks per track and what must work by the end of the week. Turn each task into a GitHub issue.

## How this maps to the proposal timeline

The proposal divides the semester into phases. We keep those phases, but each track works in parallel, and the riskiest part (live voice in Bangla) is tested in week 2 instead of waiting for integration.

| Proposal phase | Weeks | Main focus in this plan |
|---|---|---|
| Planning and Design | 1–2 | Setup, wireframes, data model, **voice spike** |
| Backend Development | 3–6 | Auth, materials, planning, sessions, usage (track A and C lead; B builds pages against the API) |
| Frontend Development | 7–10 | Live call screen, reports, history, admin UI (track B leads; A and C connect everything) |
| Integration and Testing | 11–12 | End-to-end testing, device and network tests, bug fixing |
| Demo setup and Documentation | 13–14 | Stable local demo setup, documentation, rehearsed demo, optional features |

---

## Phase 1: Planning and Design

### Week 1 — Setup (Milestone M0)

| Track | Tasks |
|---|---|
| A | Create the Next.js + TypeScript project, ESLint, Prettier. Run MongoDB locally in Docker (an Atlas project is optional). Write `lib/db.ts`. Set up GitHub Actions (lint, type check, test). |
| B | Figma wireframes: login, dashboard, upload, new session, live call, report, history, admin. Choose UI kit (Tailwind CSS, optionally shadcn/ui). Create the app layout and navigation. |
| C | Create accounts with billing alerts for the providers we will use first (Google for voice, plus the chosen LLM provider). Read the current Gemini Live and OpenAI Realtime documentation and fill in every **(verify)** item in [04-voice-and-ai.md](04-voice-and-ai.md) that can be answered from docs. Collect 3–4 real study materials as test fixtures. |
| All | First team meeting: assign track owners, agree on the working agreements in [README.md](../../README.md), create the project board. |

**Done when:** the app runs locally with `docker compose up`, CI runs on pull requests, and wireframes are reviewed.

### Week 2 — Voice spike and design (Milestone M1)

| Track | Tasks |
|---|---|
| A | Mongoose models for all collections in [02-data-model.md](02-data-model.md). Zod schemas for shared types. Seed script with an admin and a test student. |
| B | Turn wireframes into static pages with fake data (no API yet). Mobile layout for the live call screen. |
| C | **Voice spike:** a throwaway page `/dev/voice-test` that gets a token from a server route and talks to Gemini Live with a hardcoded examiner prompt. Measure response delay. Run the **Bangla test** described in [06-quality-and-deployment.md](06-quality-and-deployment.md#bangla-voice-test). Run one 20-minute call to find connection limits. |
| All | Review the spike results together and decide: keep Gemini Live, switch to another real-time API, or reduce scope (for example, Bangla as beta or shorter durations). Record the decision in [README.md](../../README.md). |

**Done when:** we have spoken to the AI in English and Bangla through our own token route, and the decision is written down.

---

## Phase 2: Backend Development

### Week 3 — Auth and accounts

| Track | Tasks |
|---|---|
| A | Auth.js with credentials (email and password, bcrypt). `POST /api/auth/register`, `GET/PATCH /api/me`. Middleware protecting `(app)` and `(admin)` routes. Role checks. Tests for auth and protected routes. |
| B | Login and register pages connected to the API, with validation and error messages. Logged-in layout with user menu. |
| C | `LlmProvider` interface, `getLlm()`, the first LLM adapter (timeouts, one retry, token usage logging), and the env startup check. First version of the question plan prompt, tested with a script against the fixtures. |

### Week 4 — Materials

| Track | Tasks |
|---|---|
| A | `POST/GET/PATCH/DELETE /api/materials`. PDF and DOCX extraction, cleaning, section splitting, size and type limits. Tests with sample files, including a scanned PDF (expect `EMPTY_TEXT`). |
| B | Upload page (drag and drop, paste text), materials list, material detail with editable text preview. |
| C | Plan prompt: tune on fixtures for viva and interview modes in English and Bangla. Zod schema for plan output, with retry on invalid JSON. |

### Week 5 — Sessions and plans

| Track | Tasks |
|---|---|
| A | `POST /api/sessions` (with minute check and rate limit), `GET /api/sessions`, `GET /api/sessions/{id}`, cancel and delete. Session status transitions enforced in the service. Usage period reset logic. |
| B | New session page: choose materials, mode, language, duration, and recording consent; show minutes left. Session detail page shell. |
| C | Plan generation service connected to `POST /api/sessions`. `buildExaminerInstructions()` with tests. `VoiceProviderServer` for Gemini: token creation with instructions, transcription, and expiry. |

### Week 6 — Start, turns, end (Milestone M2)

| Track | Tasks |
|---|---|
| A | `POST /start`, `POST /turns` (batched, duplicate-safe), `POST /end` (usage calculation). Cleanup of expired `live` sessions. API tests for each status rule. |
| B | Dashboard with recent sessions and minutes left. History page with filters. |
| C | Evaluation service and prompt; `overallScore` calculated in code. Run evaluation on 3 hand-written transcripts and compare with team judgment. |

**Milestone M2 demo:** register, log in, upload a material, create a session, and see its question plan (in a debug view or the database), all running locally with `docker compose up`.

---

## Phase 3: Frontend Development

### Week 7 — Live call screen, part 1

| Track | Tasks |
|---|---|
| A | Postman collection for all routes. Fix issues found by B and C. Add `maxDuration` to slow routes. |
| B | Live call page layout: status, countdown (from `expiresAt`), captions area, mute and end buttons, microphone permission screen. |
| C | `VoiceProviderClient` for Gemini in the browser: connect with token, mic streaming, audio playback, interruption handling, partial and final captions. |

### Week 8 — Live call screen, part 2

| Track | Tasks |
|---|---|
| A | Evaluation triggered after `/end` using `after()`, with failure status and retry route. Cloudflare R2 buckets, `lib/storage.ts`, and the recording upload, complete, and playback routes. |
| B | Connect the call page to the voice client: captions, status, countdown, end-of-call screen ("Preparing your report…"). |
| C | Transcript queue and batching to `/turns`. `ONE_MINUTE_LEFT` message. Automatic end at 0 seconds. Reconnect and session resumption (if needed from the week 2 findings). Second voice adapter: OpenAI Realtime (server token + browser client), selectable with `VOICE_PROVIDER`. Call recording: mix mic and examiner audio, record with `MediaRecorder`, upload after the call. |

### Week 9 — Reports (Milestone M3 starts)

| Track | Tasks |
|---|---|
| A | `GET /report` with `202` while evaluating. Account deletion (`DELETE /api/me`) with full data removal and a test, including recording files in R2. |
| B | Report page: overall score, summary, strengths, improvements, per-question cards with covered and missed points, full transcript, and an audio player for the recording. Polling while evaluating. "Retry evaluation" button. |
| C | Tune the evaluation prompt with real call transcripts from the team. Bangla report language check. |

### Week 10 — Admin and full flow (Milestone M3)

| Track | Tasks |
|---|---|
| A | Admin APIs: user list, change allowance, disable, usage summary. |
| B | Admin dashboard: users table with search, usage summary cards and a simple chart. Empty states and loading states across the app. |
| C | Usage and cost logging per session. Measure real cost of 10 calls and update [04-voice-and-ai.md](04-voice-and-ai.md). |

**Milestone M3 demo:** a full session from upload to report, in English and Bangla, run by someone outside the team on the local demo setup.

---

## Phase 4: Integration and Testing

### Week 11 — Testing

| Track | Tasks |
|---|---|
| A, C | Remaining LLM adapters (of `claude`, `openai`, `gemini`, `openrouter`) and a fixture run on each. |
| A | Raise API test coverage on auth, ownership, and status rules. Security checklist in [06-quality-and-deployment.md](06-quality-and-deployment.md#security-checklist). |
| B | Responsive and accessibility pass (keyboard navigation, contrast, caption font size). Playwright smoke test: register → upload → create session → report page loads. |
| C | Device and network tests: Chrome and Firefox on laptop, Chrome on Android, Safari on iPhone; normal Wi-Fi and slow mobile data. Fix voice issues found. |
| All | **Usability test** with at least 5 classmates. Each runs one 5-minute session and fills a short feedback form. |

### Week 12 — Fixing (Milestone M4)

| Track | Tasks |
|---|---|
| All | Fix bugs from week 11, highest severity first. Freeze new MVP features. Write the known-issues list. |

**Milestone M4:** all MVP features work in the local demo setup; no known bug blocks the main flow.

---

## Phase 5: Demo Setup and Documentation

### Week 13 — Release

| Track | Tasks |
|---|---|
| A | Final demo environment on the presenting laptop (clean database, all keys, seeded demo account), written run instructions. |
| B | UI polish, landing page with a short explanation and privacy note. |
| C | Optional features if time allows (see below). |
| All | Project README: setup steps, environment variables, architecture summary, screenshots. |

### Week 14 — Demo (Milestone M5)

| Track | Tasks |
|---|---|
| All | Final report and slides. Rehearse the demo twice on the presenting laptop. Record a backup demo video in case the network fails during the presentation. |

---

## Not in this roadmap

- **Hosting and deployment** (Vercel or a VPS with a domain) and **paid subscriptions with Stripe**: both are a future phase after the semester. See [07-subscriptions-and-billing.md](07-subscriptions-and-billing.md). Keep the code portable (no Vercel-only APIs where a portable one exists) so either choice stays open.

---

## Optional features (only after M4)

Pick in this order; each is small enough for about one week of one person.

1. **Speaking metrics** (C) — calculated from turns, shown on the report.
2. **Examiner personas** (C, B) — a persona list and instruction variations.
3. **Progress charts** (A, B) — `GET /api/progress` and a chart page.
4. **Weak-topic review** (A, C) — `topicProgress` updates and plan prompt changes.
5. **Score dispute button** (A, B) — dispute form and admin list.
6. **Downloadable PDF report** (B) — print stylesheet first; a PDF library only if needed.

## Cut list (if we fall behind)

Decide at the milestone meeting where we are late. Cut in this order:

1. All optional features.
2. The 20-minute duration (keep 5 and 10).
3. Admin usage chart (keep the users table and allowance editing).
4. Editable material text (keep the read-only preview).
5. Bangla mode (keep it only if the week 2 test was good; otherwise label it beta).
6. Recording playback polish (keep a plain audio player; drop seeking from the transcript).

Never cut: authentication, ownership checks, server-side time limits, transcript saving, and the report. Those are the core of the proposal.

## Weekly rhythm

| Day | Activity |
|---|---|
| Start of week | 30-minute planning meeting: demo last week's work, move issues to "This week" |
| During the week | Pull requests reviewed within 24 hours |
| End of week | Each track owner posts a 3-line update: done, next, blocked |
