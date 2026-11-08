# 03. API Specification

All routes are Next.js route handlers under `src/app/api/`. They accept and return JSON unless stated otherwise.

## Common rules

- **Auth:** Every route except register and the Auth.js routes needs a logged-in user. Admin routes also need `role: "admin"`.
- **Ownership:** A student can only read or change their own materials, sessions, and reports. Return **404** (not 403) for someone else's document, so IDs can't be probed.
- **Validation:** Request bodies are checked with Zod. Invalid input returns **400** with field errors.
- **Error format:**

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Title is required", "fields": { "title": "Required" } } }
```

| HTTP | `code` examples |
|---|---|
| 400 | `VALIDATION_ERROR`, `UNSUPPORTED_FILE`, `FILE_TOO_LARGE`, `EMPTY_TEXT` |
| 401 | `UNAUTHENTICATED` |
| 403 | `FORBIDDEN` (admin routes only), `ACCOUNT_DISABLED` |
| 404 | `NOT_FOUND` |
| 409 | `INVALID_STATUS` (for example, starting a session that is not `ready`) |
| 402 | `NO_MINUTES_LEFT` |
| 429 | `RATE_LIMITED` |
| 502 | `AI_PROVIDER_ERROR` |

- **Pagination:** List routes take `?limit=20&cursor=<id>` and return `{ items, nextCursor }`.

## Auth

| Method and path | Purpose | Body | Response |
|---|---|---|---|
| `POST /api/auth/register` | Create a student account (rate limit: 20 per hour per IP, then `429`) | `{ name, email, password }` (password at least 8 characters) | `201 { id, name, email }` |
| `/api/auth/*` | Login, logout, session (handled by Auth.js). Login is limited to 10 attempts per 15 minutes per email; further attempts fail like a wrong password | — | — |
| `GET /api/me` | Current user and usage | — | `{ id, name, email, role, preferredLanguage, minutesLeft, periodEndsAt }` |
| `PATCH /api/me` | Update name or preferred language | `{ name?, preferredLanguage? }` | Updated user |
| `DELETE /api/me` | Delete account and all data (`400` wrong password, `409` while a call or evaluation is running) | `{ password }` | `204` |

## Materials

| Method and path | Purpose | Body | Response |
|---|---|---|---|
| `POST /api/materials` | Upload a file **or** paste text | `multipart/form-data`: `title`, `kind`, and either `file` (PDF/DOCX, up to 4 MB) or `text` | `201 { id, title, kind, charCount, sections: [{ heading }] }` |
| `GET /api/materials` | List own materials | — | `{ items: [{ id, title, kind, charCount, createdAt }], nextCursor }` |
| `GET /api/materials/{id}` | Material with text preview | — | `{ id, title, kind, text, sections }` |
| `PATCH /api/materials/{id}` | Rename or correct extracted text | `{ title?, text? }` | Updated material (sections recalculated if text changed) |
| `DELETE /api/materials/{id}` | Delete a material | — | `204` |

Errors: `UNSUPPORTED_FILE`, `FILE_TOO_LARGE`, `EMPTY_TEXT` (for example, a scanned PDF with no text layer).

## Sessions

| Method and path | Purpose | Body | Response |
|---|---|---|---|
| `POST /api/sessions` | Create a session and generate its question plan | `{ materialIds, mode, language, durationSec, recordingConsent, persona? }` | `201 { id, status: "ready", questionCount }` |
| `GET /api/sessions` | Session history | `?status=completed` optional | `{ items: [{ id, mode, language, durationSec, status, overallScore?, createdAt }], nextCursor }` |
| `GET /api/sessions/{id}` | Session details | — | Session fields (no plan answers) |
| `POST /api/sessions/{id}/start` | Begin the live call | — | `{ provider, token, connectOptions, startedAt, expiresAt }` |
| `POST /api/sessions/{id}/turns` | Save transcript turns (batched) | `{ turns: [{ seq, speaker, text, startedAtMs, endedAtMs }] }` (max 50) | `{ saved: number }` |
| `POST /api/sessions/{id}/end` | End the call and start evaluation | `{ reason: "student_ended" \| "time_up" \| "disconnected" }` | `202 { status: "evaluating" }` |
| `GET /api/sessions/{id}/report` | Get the report | — | `200` report, or `202 { status: "evaluating" }` while still processing |
| `POST /api/sessions/{id}/recording/upload-url` | Get a signed URL to upload the call audio | `{ mimeType, sizeBytes }` | `{ uploadUrl, expiresAt }` |
| `POST /api/sessions/{id}/recording/complete` | Confirm the upload | `{ durationSec }` | `{ status: "available" }` |
| `GET /api/sessions/{id}/recording` | Get a short-lived playback URL | — | `{ url, expiresAt, mimeType, durationSec }` |
| `POST /api/sessions/{id}/evaluate` | Retry a failed evaluation | — | `202 { status: "evaluating" }` |
| `POST /api/sessions/{id}/cancel` | Cancel a `ready` session | — | `204` |
| `DELETE /api/sessions/{id}` | Delete session, plan, turns, report, and recording | — | `204` |

### Rules for the session routes

- **`POST /api/sessions`**
  - Rejects with `NO_MINUTES_LEFT` if the user's remaining minutes are less than the chosen duration.
  - Plan generation can take several seconds. The route waits for it and returns `ready`. If this proves too slow on Vercel's function time limit, return `202 { status: "planning" }` and let the client poll `GET /api/sessions/{id}`.
  - Rate limit: 10 sessions per user per hour.
- **`POST /start`**
  - Only allowed when status is `ready` (otherwise `INVALID_STATUS`).
  - Checks minutes again, sets `startedAt` and `expiresAt` from **server time**, then creates the voice token.
  - The examiner's expected answers (`expectedPoints`) should not reach the browser, where a student could read them in developer tools. Lock the instructions into the token on the server if the provider supports it; otherwise leave the expected points out of the instructions. See [04-voice-and-ai.md](04-voice-and-ai.md#examiner-instructions).
- **`POST /turns`**
  - Only allowed while the session is `live` or `evaluating`, and only until 60 seconds after `expiresAt` (late batches arrive after `/end` at the time limit).
  - Duplicate `seq` values are ignored (unique index), so the client can safely retry.
- **`POST /end`**
  - Allowed when `live`. Sets `endedAt = min(now, expiresAt)`, calculates `secondsUsed`, adds it to the user's usage, and starts evaluation.
  - Evaluation runs after the response is sent (Next.js `after()`), so the student is not kept waiting. The report page polls `GET /report` every 3 seconds.
  - Calling `/end` twice is safe; the second call returns the current status.

- **`GET /report`**
  - `200` with the report when the session is `completed` (it also says `recordingAvailable`, so the page only asks for the audio when there is some) (question text comes from the plan; expected points are never included), `202 { status: "evaluating" }` while it is being scored. Any other status returns `409 INVALID_STATUS` with `error.fields.status` set to the session status, so the client can tell `failed` (offer "Retry evaluation") from `live` or `cancelled`. Like the other session reads, it first closes expired calls and stuck evaluations.
- **`POST /evaluate`** only works on a `failed` session that had a call (`endedAt` set), otherwise `INVALID_STATUS`.
- **`DELETE /api/sessions/{id}`**
  - Refused with `INVALID_STATUS` (409) while the session is `live` or `evaluating`, so no turns or report are written after the delete. The session and everything attached to it are deleted in one transaction.
- **`POST /cancel`** only works on `ready` sessions (otherwise `INVALID_STATUS`).

### Rules for the recording routes

- `upload-url` is allowed only when the session has `recordingConsent: true` and status is `evaluating` or `completed`. It answers `INVALID_STATUS` once the recording is `available`; while it is still `pending`, `failed` or `missing` a new link is issued for the same file, so a dropped upload can be retried. `503 STORAGE_UNAVAILABLE` if R2 is not configured.
- It checks `mimeType` (`audio/webm` or `audio/mp4`) and `sizeBytes` (up to `MAX_RECORDING_MB`, otherwise `FILE_TOO_LARGE`), creates the storage key on the server, saves a `pending` recording, and returns a signed PUT URL valid for about 10 minutes.
- `complete` checks that the file really exists in R2 and its size matches, then sets status `available`. If no file arrived it stays `pending` (retry); if the size is wrong or over `MAX_RECORDING_MB` the file is deleted and the status becomes `failed`. The 24-hour cleanup deletes the file of any upload still `pending` after 24 hours and marks it `missing`.
- `GET /recording` returns `404` until the recording is `available`. The playback URL is valid for about 5 minutes; the report page requests a new one when needed.

## Admin

These routes are for the **owner** role (the platform administrator). A student or an examiner gets `403 FORBIDDEN`. Roles: `student` (everyone who registers), `examiner` (only created by an owner; no examiner features yet, they use the student app), `owner`.

| Method and path | Purpose | Body | Response |
|---|---|---|---|
| `GET /api/admin/users` | List users with usage | `?q=<email or name>` | `{ items: [{ id, name, email, role, isDisabled, minutesUsed, allowance }], nextCursor }` |
| `POST /api/admin/users` | Add an **examiner** account. The owner chooses the first password and passes it on. The role is not an input: it is always `examiner` | `{ name, email, password }` (password at least 8 characters) | `201 { id, name, email, role: "examiner" }`; `409 EMAIL_TAKEN` |
| `PATCH /api/admin/users/{id}` | Change allowance, disable or enable an account, or change the role to `student`, `examiner` or `owner` | `{ monthlyMinuteAllowance?, isDisabled?, role? }` | Updated user |
| `GET /api/admin/usage` | Totals for the dashboard | `?from=&to=` | `{ totalSessions, totalMinutes, sessionsByDay: [...], failedSessions, byLanguage: {...}, voice: [{ provider, model, sessions, minutes }], llm: { plan: [{ model, inputTokens, outputTokens }], evaluation: [...], inputTokens, outputTokens }, aiCostUsd, sessionsWithCost }` (`aiCostUsd` is the sum of what the sessions stored, see "Cost storage" below; the range defaults to the last 30 days) |
| `GET /api/admin/costs` | What each conversation cost in AI services (stored with the session: plan, voice, scoring, total), newest first, with totals for the whole range | `?from=&to=&limit=&cursor=` | `{ totals: { sessions, totalUsd, planUsd, voiceUsd, evaluationUsd, unpricedSessions, minutes }, items: [{ id, createdAt, user, mode, language, status, minutes, voice, planUsd, voiceUsd, evaluationUsd, totalUsd, unpriced }], nextCursor }` |
| `GET /api/admin/disputes` | Score disputes with the question, the AI score and feedback, the student's comment | `?status=open\|reviewed&limit=&cursor=` | `{ items: [{ id, status, question, topic, score, feedback, comment, user, createdAt }], nextCursor }` |
| `PATCH /api/admin/disputes/{id}` | Mark a dispute reviewed, or reopen it | `{ status: "open" \| "reviewed" }` | `{ id, status }` |

An owner cannot disable their own account or change their own role, and the last active owner cannot delete their account (`409`).

**Cost storage:** every session has `cost` ({ planUsd, voiceUsd, evaluationUsd, totalUsd, unpriced }). The plan part is written when the question plan is made, and the voice and scoring parts when scoring ends (in the same transaction as the report; the voice part is also stored if scoring fails). Prices are built in for the models in use (checked against the Gemini pricing page on 2026-11-08) and can be overridden with `COST_*` in `.env`; a model with no known price is listed under `unpriced`. The voice part is an estimate: the call length is exact, how long the examiner spoke is estimated from its words.

## Optional feature routes

| Method and path | Purpose |
|---|---|
| `POST /api/reports/{id}/disputes` | Flag a question score: `{ questionId, comment }` (comment up to 500 characters). `201 { id, status }`; `404` for someone else's report; `400` if the question was not asked; `409` if already flagged |
| `GET /api/progress` | Topic scores and score history for charts: `{ scoreHistory: [{ sessionId, date, overallScore, wordsPerMinute }]` (oldest first, last 30), `topics: [{ topic, materialTitle, rollingScore, lastPracticedAt }] }` (weakest first) |
| ~~`GET /api/sessions/{id}/report.pdf`~~ | **Not built, by decision (2026-11-08).** The report page has a "Download as PDF" button that opens the browser's print window with a print layout (no menu, buttons, transcript or dispute controls). The browser draws Bangla text correctly; server-side PDF libraries handle Bengali conjuncts poorly and would need an embedded font. |

## Testing the API

Every route gets:

1. A Postman (or Bruno) request saved in a shared collection, with example bodies.
2. Automated tests for: success, missing auth (401), someone else's document (404), invalid body (400), and wrong status (409) where relevant. See [06-quality-and-deployment.md](06-quality-and-deployment.md#testing-strategy).
