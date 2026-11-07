# MockTalk Development Plan

MockTalk is a web app where a student uploads study material, starts a timed live voice call with an AI examiner, and gets a scored report afterwards. This is the team's plan for building it during the 14-week semester; the detailed plan files are in [docs/dev-plan/](docs/dev-plan/). The project proposal ([../../ProjectProposal.md](docs/ProjectProposal.md)) says *what* we promised; these files say *how* we build it.

## Files in this plan

| File | What it covers |
|---|---|
| [README.md](README.md) | Key decisions, team roles, working agreements, milestones (this file) |
| [01-architecture.md](docs/dev-plan/01-architecture.md) | System components, live-call sequence, folder structure, voice provider interface, environment variables |
| [02-data-model.md](docs/dev-plan/02-data-model.md) | MongoDB collections, fields, indexes, data retention |
| [03-api-spec.md](docs/dev-plan/03-api-spec.md) | Every API route: auth, request, response, errors; session status rules |
| [04-voice-and-ai.md](docs/dev-plan/04-voice-and-ai.md) | Question plan generation, examiner instructions, live session lifecycle, evaluation, cost controls |
| [05-roadmap.md](docs/dev-plan/05-roadmap.md) | Week-by-week tasks per track, milestones, what to cut if we fall behind |
| [06-quality-and-deployment.md](docs/dev-plan/06-quality-and-deployment.md) | Testing, the Bangla voice test, security checklist, demo preparation, future deployment |
| [07-subscriptions-and-billing.md](docs/dev-plan/07-subscriptions-and-billing.md) | **Future SaaS phase, not built this semester:** subscription plans, Stripe, entitlements, production-readiness checklist |

## Key decisions

These are settled unless the "revisit when" condition happens.

| Decision | Choice | Why | Revisit when |
|---|---|---|---|
| Framework | Next.js (App Router) with TypeScript | Frontend and backend in one project; keeps API keys on the server | Never for this semester |
| Database | MongoDB Atlas with Mongoose | Flexible documents fit transcripts and AI output; free tier is enough | Never for this semester |
| Auth | Auth.js (NextAuth) with email and password | Proven library; avoids writing our own session handling | Never for this semester |
| Live voice | Real-time speech-to-speech, chosen with `VOICE_PROVIDER`: **Gemini Live (default)** or OpenAI Realtime | Cheapest option we found, lists Bengali, built-in turn-taking | Bangla test fails, or cost/limits are worse than expected |
| Question plan and evaluation | Chosen with `LLM_PROVIDER`: Claude (default, Sonnet), OpenAI, Gemini, or OpenRouter | Swap providers without code changes; Claude has strong reasoning and structured JSON | Cost or quality problems (switch model or provider in `.env`) |
| Voice architecture | One provider behind a `VoiceProvider` interface | Lets us add a cascaded STT + Claude + TTS pipeline later without a rewrite | After MVP, only if needed |
| Uploaded files | Extract text, then discard the file | No file storage service needed; less private data held | If we add "download original" later |
| Audio recordings | Saved with the student's consent: mic and examiner audio mixed into one compressed file in the browser, uploaded to Cloudflare R2 (private) | Students can replay their calls; keeps large files out of MongoDB and out of our request bodies | If storage cost or privacy concerns grow |
| Hosting | **Semester: your own machine, run with Docker Compose** (app + MongoDB). **Later: a VPS with a real domain, or Vercel (not decided)** | The semester demo runs locally, so no deployment work or hosting cost; the code stays portable so either target works later | The project becomes a real product |
| Payments | **None this semester.** Stripe subscriptions are a future SaaS phase ([07](docs/dev-plan/07-subscriptions-and-billing.md)) | The semester project is not a SaaS; billing would add scope and legal work | When the project becomes a product |

## Team roles

We have three members, so we split the work into three tracks. Each track has one owner who is responsible for it being finished, but anyone can pick up a task. Fill in the names at the first team meeting.

| Track | Owner | Main responsibility | Also helps with |
|---|---|---|---|
| **A. Backend and data** | _(name)_ | Auth, database models, materials upload and extraction, session and usage APIs, admin APIs | API tests, deployment |
| **B. Frontend and UX** | _(name)_ | All pages and components, live call screen, report and history pages, admin dashboard UI, responsive design | Usability testing, Figma wireframes |
| **C. Voice and AI** | _(name)_ | Voice provider integration, question plan and evaluation prompts, transcript capture, cost tracking, Bangla testing | Live-call testing, prompt tuning |

Shared by everyone: code review, testing, documentation, and the final demo.

> The course guideline allows at most two members per team, and the proposal lists three. Confirm with the instructor. If the team must be two people, merge track C into tracks A (prompts, evaluation) and B (voice client), and move the optional features in [05-roadmap.md](docs/dev-plan/05-roadmap.md) to "cut".

## Working agreements

- **Repository:** One GitHub repository. `main` always runs with `docker compose up`. There is no automatic deployment this semester.
- **Branches:** `feature/<short-name>` or `fix/<short-name>`, created from `main`.
- **Pull requests:** Every change goes through a pull request with at least one review from another member. Keep pull requests small (ideally under 400 changed lines).
- **Checks before merge:** Lint, type check, and unit tests pass in GitHub Actions (set up in week 1).
- **Task tracking:** GitHub Issues and a GitHub Projects board with columns *Backlog, This week, In progress, In review, Done*. Every task in [05-roadmap.md](docs/dev-plan/05-roadmap.md) becomes an issue.
- **Meetings:** One weekly planning meeting (30 minutes: review last week, pick this week's issues) and short async updates in the team chat on other days.
- **Secrets:** API keys live only in `.env.local` (never committed) only. Each member uses their own development keys where possible.
- **Spending:** One shared, capped billing account per AI provider. Set a monthly budget alert on each.

## Milestones

| Milestone | End of week | What we can demo |
|---|---|---|
| **M0: Setup done** | 1 | Repo, CI, app and database running locally in Docker, Figma wireframes |
| **M1: Voice spike** | 2 | A test page where we talk to the AI in English and Bangla; written result of the Bangla test |
| **M2: Backend core** | 6 | Register, log in, upload material, create a session with a question plan (via API and basic pages) |
| **M3: Full flow** | 10 | Start a timed live call from the UI, see captions, get a report, view history |
| **M4: Feature complete** | 12 | All MVP features tested on laptop and phone; admin dashboard; known bugs listed |
| **M5: Final release** | 14 | Stable local demo setup, documentation, rehearsed demo, optional features if time allowed |

Each milestone ends with a 15-minute internal demo. If a milestone is missed, use the cut list in [05-roadmap.md](docs/dev-plan/05-roadmap.md) at that meeting, not later.

## Definition of done (for any task)

A task is done when:

1. The code is merged into `main` through a reviewed pull request.
2. Lint, type check, and tests pass in CI.
3. It works in the Docker setup (`docker compose up`), not only on one person's machine.
4. New API routes check authentication and ownership.
5. Any new environment variable is added to `.env.example`.
6. If behavior changed, the relevant file in this plan is updated.
