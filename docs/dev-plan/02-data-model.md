# 02. Data Model

MongoDB Atlas, accessed through Mongoose. Every document has `createdAt` and `updatedAt` (Mongoose `timestamps: true`). IDs are MongoDB `ObjectId`s.

```mermaid
erDiagram
    USER ||--o{ MATERIAL : owns
    USER ||--o{ SESSION : runs
    SESSION }o--o{ MATERIAL : uses
    SESSION ||--|| PLAN : has
    SESSION ||--o{ TURN : contains
    SESSION ||--o| REPORT : produces
    SESSION ||--o| RECORDING : "may have"
    REPORT ||--o{ DISPUTE : "may receive"
```

The proposal lists `transcripts` as a collection. We store transcript turns in a `turns` collection (one document per turn) instead of one large document, because turns arrive in batches during the call and appending small documents is simpler and safer than growing one array.

## users

| Field | Type | Notes |
|---|---|---|
| `name` | string | Required, 2–60 characters |
| `email` | string | Required, lowercase, **unique index** |
| `passwordHash` | string | bcrypt hash; never returned by any API |
| `role` | `"student" \| "examiner" \| "owner"` | Default `student`. Examiners are only created by an owner from the admin dashboard (no examiner features or plan yet). The owner runs the platform and has the admin dashboard. Never taken from user input at sign-up |
| `monthlyMinuteAllowance` | number | Default from `DEFAULT_MONTHLY_MINUTES` |
| `secondsUsedThisPeriod` | number | Usage in the current period, in seconds (shown to users as minutes) |
| `periodStart` | Date | Start of the current monthly period; reset logic in [04-voice-and-ai.md](04-voice-and-ai.md#cost-and-usage-controls) |
| `preferredLanguage` | `"en" \| "bn"` | Default `en` |
| `isDisabled` | boolean | Admin can disable an account |

## materials

| Field | Type | Notes |
|---|---|---|
| `userId` | ObjectId → users | **Index** |
| `title` | string | Required, up to 120 characters |
| `kind` | `"notes" \| "cv" \| "job_description" \| "other"` | Helps choose the mode |
| `sourceType` | `"pdf" \| "docx" \| "text"` | |
| `originalFileName` | string | Optional; the file itself is not stored |
| `text` | string | Extracted, cleaned text. Capped at about 200,000 characters |
| `sections` | `{ heading: string, text: string }[]` | Split by headings, or by about 3,000 characters when no headings exist |
| `charCount` | number | For limits and display |

Index: `{ userId: 1, createdAt: -1 }`.

MongoDB documents are limited to 16 MB, so the 200,000-character cap leaves plenty of room.

## sessions

| Field | Type | Notes |
|---|---|---|
| `userId` | ObjectId → users | **Index** |
| `materialIds` | ObjectId[] → materials | One or more |
| `mode` | `"viva" \| "interview"` | |
| `language` | `"en" \| "bn"` | |
| `persona` | string | Default `"friendly_examiner"`; personas are an optional feature |
| `durationSec` | `300 \| 600 \| 1200` | |
| `recordingConsent` | boolean | Student agreed to save the audio for this session |
| `status` | see below | **Index** with `userId` |
| `voiceProvider` | string | e.g. `"gemini-live"` |
| `voiceModel` | string | Exact model used, for comparing quality later |
| `startedAt` | Date | Set by the server on `/start` |
| `expiresAt` | Date | `startedAt + durationSec` |
| `endedAt` | Date | Set on `/end` or by cleanup |
| `endReason` | `"time_up" \| "student_ended" \| "disconnected" \| "error"` | |
| `secondsUsed` | number | `min(endedAt, expiresAt) - startedAt`, calculated on the server |
| `cost` | object | What the conversation cost in AI services, in US dollars: `planUsd` (written when the plan is made), `voiceUsd` and `evaluationUsd` (written when scoring ends, in the same transaction as the report), `totalUsd` (sum of the priced parts) and `unpriced` (parts whose model has no known price). Each part is set once, so a retried scoring never counts twice. Prices: `src/services/costs/pricing.ts` |
| `errorMessage` | string | Optional, for failed sessions |

Index: `{ userId: 1, createdAt: -1 }` and `{ status: 1, expiresAt: 1 }` (used by cleanup).

### Session status

```mermaid
stateDiagram-v2
    [*] --> planning: POST /api/sessions
    planning --> ready: plan saved
    planning --> failed: plan generation error
    ready --> live: POST /start
    live --> evaluating: POST /end, or expiresAt passed
    evaluating --> completed: report saved
    evaluating --> failed: evaluation error (can retry)
    ready --> cancelled: student cancels
    completed --> [*]
```

Only these transitions are allowed. The sessions service rejects any other change.

## plans

One per session. Created before the call.

| Field | Type | Notes |
|---|---|---|
| `sessionId` | ObjectId → sessions | **Unique index** |
| `questions` | array of question objects | See below |
| `model` | string | Claude model used |
| `llmProvider` | string | Provider of the plan call, kept so its cost can be priced later |
| `inputTokens`, `outputTokens` | number | Token counts of the plan call, for cost reports |

Each question:

| Field | Type | Notes |
|---|---|---|
| `id` | string | `q1`, `q2`, … |
| `topic` | string | Short topic name, used for progress tracking |
| `question` | string | In the session language |
| `difficulty` | `"easy" \| "medium" \| "hard"` | |
| `expectedPoints` | string[] | 2–5 key points a good answer contains |
| `sourceSection` | string | Heading of the material section it came from |

The exact JSON schema and prompt are in [04-voice-and-ai.md](04-voice-and-ai.md#question-plan-generation).

## turns

| Field | Type | Notes |
|---|---|---|
| `sessionId` | ObjectId → sessions | **Index** with `seq` |
| `seq` | number | Order within the session; **unique index** `{ sessionId, seq }` prevents duplicates when the client retries |
| `speaker` | `"examiner" \| "student"` | |
| `text` | string | Up to 4,000 characters |
| `startedAtMs` | number | Offset from call start |
| `endedAtMs` | number | |

## reports

| Field | Type | Notes |
|---|---|---|
| `sessionId` | ObjectId → sessions | **Unique index** |
| `userId` | ObjectId → users | For fast history queries |
| `overallScore` | number | 0–100 |
| `summary` | string | 2–4 sentences |
| `strengths` | string[] | |
| `improvements` | string[] | Concrete next steps |
| `questionResults` | array | One per question actually asked (see below) |
| `speakingMetrics` | object | Optional feature: `wordsPerMinute`, `fillerWordCount`, `longPauseCount` |
| `llmProvider`, `model` | string | Provider and model used, so results can be compared later (`model` is `none` when no answers were recorded) |
| `inputTokens`, `outputTokens` | number | Token counts of the evaluation call, for cost reports |

Each question result: `questionId`, `asked` (boolean), `score` (0–10), `coveredPoints` (string[]), `missedPoints` (string[]), `feedback` (string).

## recordings

One per session, only when `recordingConsent` is true. The audio file itself is in Cloudflare R2; this document only describes it.

| Field | Type | Notes |
|---|---|---|
| `sessionId` | ObjectId → sessions | **Unique index** |
| `userId` | ObjectId → users | **Index**, for ownership checks and account deletion |
| `storageKey` | string | `recordings/<userId>/<sessionId>.<ext>`, created by the server |
| `mimeType` | string | `audio/webm` (Chrome, Firefox) or `audio/mp4` (Safari) |
| `sizeBytes` | number | Checked against `MAX_RECORDING_MB` |
| `durationSec` | number | From the client, capped at the session duration |
| `status` | `"pending" \| "available" \| "missing" \| "failed"` | `pending` after the upload URL is issued; `available` after the server confirms the file exists; `missing` if no upload arrives within 24 hours |
| `uploadedAt` | Date | |

## topicProgress (optional feature: weak-topic review)

| Field | Type | Notes |
|---|---|---|
| `userId` | ObjectId | **Unique index** `{ userId, materialId, topic }` |
| `materialId` | ObjectId | |
| `topic` | string | |
| `recentScores` | number[] | The last 3 scores of this topic (0 to 10), one per session |
| `rollingScore` | number | Average of `recentScores` |
| `lastPracticedAt` | Date | |

Updated in the evaluation transaction (an aggregation-pipeline upsert keeps the window atomic). Deleted with the material and with the account; kept when a single session is deleted, because it is the student's own progress. The weakest topics (rolling score under 6, or not practiced for 14 days; at most 3) are added to the next plan prompt for the same materials.

## disputes (optional feature)

| Field | Type | Notes |
|---|---|---|
| `reportId` | ObjectId | |
| `userId` | ObjectId | |
| `questionId` | string | |
| `comment` | string | Up to 500 characters |
| `status` | `"open" \| "reviewed"` | |

## Data retention and deletion

- **Audio:** stored only when the student agreed for that session, as one compressed file in Cloudflare R2 (private bucket). Kept until the student deletes the session or the account.
- **Uploaded files:** only extracted text is stored.
- **Deleting a material** does not delete past sessions, but those sessions show "material deleted".
- **Deleting a session** deletes its plan, turns, report, disputes, and recording (the database record and the file in R2).
- **Deleting an account** deletes all of the user's materials, sessions, plans, turns, reports, recordings (records and R2 files), progress, and disputes. Implement this in one service function and test it.
- **Abandoned sessions** in `planning` or `ready` for more than 24 hours are cancelled by the cleanup step.
