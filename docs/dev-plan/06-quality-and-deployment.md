# 06. Quality and Deployment

## Testing strategy

| Level | Tool | What it covers | When it runs |
|---|---|---|---|
| Unit | Vitest | Services (status transitions, usage calculation, section splitting, score calculation), prompt builders, Zod schemas | Every pull request (CI) |
| API | Vitest + a test MongoDB (MongoDB Memory Server or a separate Atlas test database) | Each route: success, 401, 404 for other users' data, 400 for bad input, 409 for wrong status | Every pull request (CI) |
| AI output | Commands in `src/commands/` run by hand | Plan and evaluation quality on the fixtures in `tests/fixtures/materials/` | Before merging any prompt change |
| End-to-end | Playwright | Smoke test: register → upload → create session → open report page. The live call itself is mocked (see below) | Every pull request, against the preview URL if possible |
| Voice | Manual test sessions | Real calls on real devices and networks | Weeks 2, 8, 11 |
| Usability | 5+ classmates | Can they complete a session without help? | Week 11 |

**Mocking AI in automated tests:** Claude and the voice provider are never called from CI. Use a fake `VoiceProviderServer`/`VoiceProviderClient` and a fake `LlmProvider` that return fixed data. This keeps tests fast, free, and stable.

**Coverage target:** focus on services and routes, not a percentage. Every status rule and every ownership check must have a test.

## Bangla voice test

Run in week 2 (and again in week 11 with the finished app).

**Setup**

- 3 testers, normal phone or laptop microphones, normal rooms (not silent studios).
- One fixture material in English (for example, database notes).
- One session in Bangla mode on each voice provider (Gemini Live and OpenAI Realtime), to choose the default `VOICE_PROVIDER`.

**Script (each tester)**

1. Answer 5 questions in Bangla.
2. Answer 5 questions in mixed Bangla and English, using technical terms.
3. Interrupt the examiner once while it is talking.
4. Stay silent for 10 seconds once.

**Record for every answer**

| Check | Score |
|---|---|
| Transcript meaning is correct | yes / partly / no |
| Technical terms transcribed correctly | yes / partly / no |
| Examiner reply is natural, correct Bangla | yes / partly / no |
| Examiner's follow-up makes sense | yes / no |
| Response delay | seconds (rough) |

**Decision rule**

- At least 80% "yes" on meaning and natural replies → Bangla is a normal feature.
- 50–80% → Bangla stays, labeled "Beta".
- Below 50% → remove Bangla for this semester, explain why in the final report, and note the cascaded pipeline as future work.

## Device and network test matrix (week 11)

| Device | Browser | Network | Result |
|---|---|---|---|
| Windows or Linux laptop | Chrome | Wi-Fi | |
| Windows or Linux laptop | Firefox | Wi-Fi | |
| Android phone | Chrome | Wi-Fi | |
| Android phone | Chrome | Mobile data | |
| iPhone | Safari | Wi-Fi | |
| Any | Chrome | Throttled "Slow 4G" (DevTools) | |

For each: microphone permission works, audio plays without echo (test with and without headphones), captions appear, countdown ends the call, report is generated, and the recording uploads and plays back.

## Security checklist

Complete before Milestone M4.

- [ ] Passwords hashed with bcrypt (cost 10 or more); never logged or returned.
- [ ] `AUTH_SECRET`, `VOICE_API_KEY`, `LLM_API_KEY`, `MONGODB_URI`, and the R2 keys exist only on the server and in Vercel settings. Search the built client bundle to confirm no key appears.
- [ ] Every route checks authentication; admin routes check role.
- [ ] Every route that takes an ID checks ownership and returns 404 otherwise.
- [ ] All inputs validated with Zod; uploads limited by size and type (check file content, not only the extension).
- [ ] Voice tokens are short-lived and single-use where the provider allows it.
- [ ] R2 buckets are private (no public access); upload and playback URLs are signed and expire within minutes; storage keys are created by the server; recording files are deleted with sessions and accounts.
- [ ] Expected answers are not exposed to the browser (see [04-voice-and-ai.md](04-voice-and-ai.md#examiner-instructions)).
- [ ] Rate limits on register, login, upload, and session creation.
- [ ] MongoDB Atlas network access restricted, and a database user with only the needed permissions.
- [ ] Prompt injection: uploaded material is placed inside clearly marked tags in prompts, with an instruction to treat it as content, not instructions. Evaluation output is validated before saving.
- [ ] Privacy note on the landing page: audio is recorded only with consent, recordings and transcripts are private, and users can delete everything.

## Environments

> **Semester setup:** the app runs only on the presenting machine with Docker Compose (the Local row). The Preview and Production rows and the Deployment steps below are the **future** path to a hosted product (Vercel or a VPS, not decided) and are not part of the semester work.

| Environment | Branch | Database | AI keys | URL |
|---|---|---|---|---|
| Local | any | `mocktalk_dev` (Atlas, shared by the team) or local MongoDB | Personal development keys with low limits | `localhost:3000` |
| Preview | pull requests | `mocktalk_dev` | Development keys | Vercel preview URL |
| Production | `main` | `mocktalk_prod` | Production keys with billing alerts | Vercel production URL |

## Deployment steps

1. **MongoDB Atlas:** create the cluster (free tier), `mocktalk_dev` and `mocktalk_prod` databases, a database user per environment, and network access settings that work with Vercel **(verify the recommended Atlas setup for Vercel)**.
2. **Cloudflare R2:** create private buckets `mocktalk-dev` and `mocktalk-prod`, an API token limited to those buckets, and a CORS rule allowing `PUT` and `GET` from localhost, the Vercel preview domain, and the production domain.
3. **Vercel:** import the GitHub repo; set environment variables separately for Preview and Production; set the Node.js version to match local development.
4. **Indexes:** run the index creation script once per database (`pnpm db:indexes`), rather than relying on Mongoose auto-indexing in production.
5. **First owner:** the seeders in `src/seeders/` hold demo passwords and refuse to run against a non-local database. In production, sign up normally, then make that account the owner by changing its `role` field to `owner` in the database (Atlas or MongoDB Compass).
6. **Smoke test** on the production URL after every production deploy: log in, upload, start a 5-minute session, see the report.
7. **Rollback:** use Vercel's "Promote to production" on the previous deployment if a release breaks the main flow.

## Deployment on your own VPS (Docker)

The same code runs on Vercel or on a VPS. The VPS setup is `Dockerfile` (small standalone server image) plus `docker-compose.prod.yml`, which has optional parts chosen by `COMPOSE_PROFILES`:

| Profile | Adds | Leave it out when |
|---|---|---|
| `db` | MongoDB 8 with a password and a replica set (needed for transactions), an app-only database user, a daily `mongodump` into `./backups` (kept `BACKUP_KEEP_DAYS` days) | you use Atlas: set `MONGODB_URI` instead |
| `caddy` | HTTPS with an automatic certificate for `DOMAIN` (ports 80 and 443) | you have your own proxy: point it at `127.0.0.1:3000` |

1. A VPS with Docker, a DNS record for the domain pointing at it, and ports 80/443 open. MongoDB publishes no port.
2. `cp .env.production.example .env.production` and fill it in (`openssl rand -base64 32` for `AUTH_SECRET`, `openssl rand -base64 756 | tr -d '\n'` for `MONGO_KEY`). Set `AUTH_URL` to the public https address. Never commit this file.
3. `docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build`
4. Indexes, once per database and after schema changes: `docker compose --env-file .env.production -f docker-compose.prod.yml --profile tools run --rm tools pnpm db:indexes`
5. First owner: sign up in the browser, then set the role in the database: `docker compose --env-file .env.production -f docker-compose.prod.yml exec mongo mongosh -u root -p <MONGO_ROOT_PASSWORD> --authenticationDatabase admin mocktalk --eval 'db.users.updateOne({email:"you@example.com"},{$set:{role:"owner"}})'`
6. Update: `git pull`, then step 3 again. Check `https://<domain>/api/health` (200 = app and database are up; the container also has a healthcheck).
7. Restore a backup: `mongorestore --uri "mongodb://root:<pw>@localhost:27017/?authSource=admin&replicaSet=rs0" --gzip --archive=backups/<file>.archive.gz --drop` (run it from a `mongo:8` container on the compose network). Copy `./backups` off the server regularly: a backup on the same disk is not a full backup.

`db:seed` and `db:fresh` refuse to run when `NODE_ENV=production` (the `tools` service sets it), whatever the database host is.

## Monitoring

- **Errors:** Vercel function logs; optionally Sentry (free tier) for both client and server errors.
- **AI usage:** the per-session log of provider, model, seconds, and Claude tokens; the admin usage page shows totals.
- **Costs:** check the billing pages of every provider in use weekly during weeks 8–14. Billing alerts as set in week 1.
- **Failed sessions:** the admin usage page shows the count of `failed` sessions; review them weekly.

## Documentation deliverables

| Document | Owner | Due |
|---|---|---|
| Project README (setup, environment variables, scripts, architecture summary) | A | Week 13 |
| User guide (one page with screenshots) | B | Week 13 |
| AI and voice notes (final prompts, provider findings, costs) — update [04-voice-and-ai.md](04-voice-and-ai.md) | C | Week 13 |
| Test results (Bangla test, device matrix, usability feedback summary) | All | Week 12 |
| Final report and slides | All | Week 14 |

## Demo preparation (week 14)

- Run the demo from the presenting laptop with `docker compose up`, a clean database, and a dedicated demo account with enough minutes. Test the internet connection and the microphone permission in the demo room beforehand (the AI providers need internet; `localhost` counts as a secure context for the microphone, but a phone on the same Wi-Fi would need HTTPS).
- Prepare one material in advance (already uploaded) to avoid waiting on upload during the demo.
- Use headphones during the live demo to avoid echo.
- Demo a 5-minute session, then show a report prepared earlier from a longer session.
- Keep a recorded backup video of the full flow in case the network or a provider fails.
