# 01. Architecture

## System overview

```mermaid
flowchart TB
    subgraph Browser["Browser: Next.js client"]
        UI["Pages: dashboard, upload, live call, report, admin"]
        VC["Voice client: mic capture, audio playback, captions"]
    end

    subgraph Server["Next.js server (local Docker now; Vercel or a VPS later)"]
        AUTH["Auth.js"]
        API["API route handlers"]
        SVC["Services: materials, planning, sessions, evaluation, usage"]
    end

    DB[("MongoDB Atlas")]
    VOICE["Real-time Voice AI API<br/>(Gemini Live or OpenAI Realtime)"]
    LLM["Text AI API<br/>(Claude, OpenAI, Gemini, or OpenRouter)"]
    STORE[("Audio storage<br/>(Cloudflare R2, private)")]

    UI -->|"HTTPS + session cookie"| API
    API --> AUTH
    API --> SVC
    SVC <--> DB
    SVC -->|"create plan, evaluate transcript"| LLM
    SVC -->|"create short-lived token"| VOICE
    VC <-->|"live audio + transcription,<br/>using the short-lived token"| VOICE
    VC -->|"transcript turns"| API
    SVC -->|"signed upload and playback URLs"| STORE
    VC -->|"upload recording with signed URL"| STORE
```

**Key point:** live audio never passes through our server. The server creates a short-lived, restricted token, and the browser connects straight to the voice provider with it. This is what makes the app work on Vercel, which does not support long-lived connections in server functions. The call recording follows the same idea: the browser uploads it straight to Cloudflare R2 with a short-lived signed URL, so large files never pass through our server.

## Component responsibilities

| Component | Responsibility | Owner track |
|---|---|---|
| Pages and components | All UI, forms, client-side validation, responsive layout | B |
| Voice client | Request microphone, connect to provider, play audio, show captions and countdown, send transcript turns, end the call | C (logic), B (UI) |
| Recording | Mix microphone and examiner audio, record it with `MediaRecorder`, upload it with a signed URL, play it back on the report page | C (recording), A (storage routes), B (player) |
| API route handlers | Parse and validate input (Zod), check auth and ownership, call services, return JSON | A |
| Services | Business logic, kept separate from route handlers so it can be unit-tested | A, C |
| `VoiceProvider` | Hide provider-specific code behind one interface (server and client parts) | C |
| `LlmProvider` | Question plan generation and evaluation through the provider chosen in `.env`, with JSON output validated by Zod | C |
| MongoDB models | Mongoose schemas and indexes | A |

## Live call sequence

```mermaid
sequenceDiagram
    actor S as Student
    participant B as Browser
    participant N as Next.js server
    participant C as Text AI (LLM_PROVIDER)
    participant V as Voice API
    participant D as MongoDB
    participant R as Audio storage (R2)

    S->>B: Choose materials, mode, language, duration
    B->>N: POST /api/sessions
    N->>D: Check minutes left, load materials
    N->>C: Generate question plan
    C-->>N: Plan (JSON)
    N->>D: Save session (status: ready) and plan
    N-->>B: sessionId
    S->>B: Press "Start call"
    B->>N: POST /api/sessions/{id}/start
    N->>V: Create short-lived token with examiner instructions
    N->>D: status: live, startedAt, expiresAt
    N-->>B: token, expiresAt
    B->>V: Connect with token, stream mic audio
    loop Until time is up or student ends the call
        V-->>B: Examiner audio + transcription
        B->>V: Student audio
        B->>B: Record mic + examiner audio locally (if consent)
        B->>N: POST /api/sessions/{id}/turns (batched every ~10 s)
        N->>D: Append turns
    end
    B->>N: POST /api/sessions/{id}/end
    N->>D: status: evaluating, endedAt, record minutes used
    N->>C: Evaluate transcript against plan
    C-->>N: Scores and feedback (JSON)
    N->>D: Save report, status: completed
    opt Recording consent given
        B->>N: POST /api/sessions/{id}/recording/upload-url
        N-->>B: Signed upload URL
        B->>R: PUT audio file
        B->>N: POST /api/sessions/{id}/recording/complete
        N->>R: Check the file exists
        N->>D: Recording status: available
    end
    B->>N: GET /api/sessions/{id}/report
    N-->>B: Report
```

If the browser closes without calling `/end`, a cleanup step (see [04-voice-and-ai.md](04-voice-and-ai.md#timer-and-ending)) finalizes the session on the next request after `expiresAt`.

## Folder structure

```
mocktalk/
├─ src/
│  ├─ app/
│  │  ├─ (auth)/login/page.tsx
│  │  ├─ (auth)/register/page.tsx
│  │  ├─ (app)/dashboard/page.tsx
│  │  ├─ (app)/materials/page.tsx
│  │  ├─ (app)/materials/new/page.tsx
│  │  ├─ (app)/sessions/new/page.tsx         # choose mode, language, duration
│  │  ├─ (call)/sessions/[id]/call/page.tsx  # live call screen (full screen, no sidebar)
│  │  ├─ (app)/sessions/[id]/page.tsx        # session details and its report
│  │  ├─ (app)/history/page.tsx
│  │  ├─ (admin)/admin/page.tsx
│  │  └─ api/                                # route handlers (see 03-api-spec.md)
│  ├─ components/                            # UI components
│  ├─ lib/
│  │  ├─ db.ts                               # cached Mongoose connection
│  │  ├─ auth.ts                             # Auth.js config
│  │  ├─ storage.ts                          # Cloudflare R2: signed URLs, delete
│  │  ├─ validation/                         # Zod schemas shared by client and server
│  │  ├─ ai/
│  │  │  ├─ llm.ts                           # getLlm(): picks the provider from LLM_PROVIDER
│  │  │  ├─ providers/                       # claude.ts, openai.ts, gemini.ts, openrouter.ts
│  │  │  ├─ prompts/                         # plan, examiner, evaluator templates
│  │  │  └─ schemas.ts                       # Zod schemas for AI JSON output
│  │  └─ voice/
│  │     ├─ types.ts                         # VoiceProvider interfaces
│  │     ├─ index.ts                         # picks the provider from VOICE_PROVIDER
│  │     ├─ gemini/server.ts, gemini/client.ts
│  │     └─ openai/server.ts, openai/client.ts
│  ├─ models/                                # Mongoose models
│  └─ services/                              # materials, planning, sessions, evaluation, usage
├─ tests/                                    # unit and API tests
├─ tests/e2e/                                # Playwright smoke tests
├─ .env.example
└─ README.md
```

## Voice provider interface

All provider-specific code lives in `src/lib/voice/<provider>/`. The rest of the app only uses these types. This is what lets us add a cascaded STT + Claude + TTS provider later.

```ts
// src/lib/voice/types.ts (sketch, not final code)

export type VoiceLanguage = "en" | "bn";

export interface VoiceSessionConfig {
  sessionId: string;
  language: VoiceLanguage;
  instructions: string;        // examiner system instructions built from the plan
  maxDurationSec: number;      // 300, 600 or 1200
}

// Runs on the server
export interface VoiceProviderServer {
  name: "gemini" | "openai";   // stored on the session
  createClientToken(config: VoiceSessionConfig): Promise<{
    token: string;
    expiresAt: Date;
    connectOptions: Record<string, unknown>; // model name etc. for the client
  }>;
}

export interface TranscriptTurn {
  speaker: "examiner" | "student";
  text: string;
  startedAtMs: number;         // offset from call start
  endedAtMs: number;
}

// Runs in the browser
export interface VoiceProviderClient {
  prepare(): Promise<void>;      // microphone permission and audio setup, called from a click
  connect(token: string, connectOptions: Record<string, unknown>): Promise<void>;
  onTurn(handler: (turn: TranscriptTurn & { seq: number }) => void): void;
  onPartialCaption(handler: (speaker: TranscriptTurn["speaker"], text: string) => void): void;
  onStatus(handler: (status: "connecting" | "live" | "reconnecting" | "closed" | "error") => void): void;
  sendText(text: string): void;  // e.g. the 1-minute wrap-up notice
  setMuted(muted: boolean): void;
  disconnect(): Promise<void>;
}
```

## AI provider selection

The live call and the text jobs use **separate** provider settings, because only some providers offer real-time speech-to-speech.

| Job | Setting | Supported providers |
|---|---|---|
| Live voice call (real-time speech-to-speech) | `VOICE_PROVIDER` | `gemini` (Gemini Live), `openai` (OpenAI Realtime) |
| Question plan and evaluation (text) | `LLM_PROVIDER` | `claude`, `openai`, `gemini`, `openrouter` |

Claude and OpenRouter have no real-time speech-to-speech API, so they can only be used for the text jobs.

```ts
// src/lib/ai/types.ts (sketch)
export type LlmProviderName = "claude" | "openai" | "gemini" | "openrouter";

export interface LlmProvider {
  name: LlmProviderName;
  // Returns JSON that matches the given Zod schema; retries once if it doesn't.
  generateJson<T>(args: {
    system: string;
    prompt: string;
    schema: z.ZodType<T>;
    maxTokens?: number;
  }): Promise<{ data: T; usage: { inputTokens: number; outputTokens: number } }>;
}
```

- `getLlm()` in `src/lib/ai/llm.ts` and `getVoiceProvider()` in `src/lib/voice/index.ts` read the settings and return the matching adapter. The rest of the app never checks which provider is in use.
- **Startup check** (`src/lib/env.ts`, validated with Zod when the server starts): unknown provider names, a missing key or model, or `VOICE_PROVIDER` set to `claude` or `openrouter` stop the app with a clear error.
- We don't validate model names; the team chooses models that the provider supports (real-time models for `VOICE_MODEL`). A wrong name fails on the first call, with the provider's error shown in the logs.
- Each session stores `voiceProvider` and `voiceModel`, and each report stores the LLM provider and model, so results can be compared later.
- **Build order:** Gemini voice and one LLM provider first; the other adapters after the main flow works (see [05-roadmap.md](05-roadmap.md)).

## Environment variables

Listed in `.env.example` with empty values.

| Variable | Used by | Notes |
|---|---|---|
| `MONGODB_URI` | Server | Atlas connection string; separate databases for dev and production |
| `AUTH_SECRET` | Auth.js | Random 32+ byte string |
| `VOICE_PROVIDER` | Live call | `gemini` or `openai` |
| `VOICE_API_KEY` | Voice token creation | Server only, never sent to the browser |
| `VOICE_MODEL` | Live call | A real-time speech-to-speech model from that provider |
| `LLM_PROVIDER` | Question plan, evaluation | `claude`, `openai`, `gemini`, or `openrouter` |
| `LLM_API_KEY` | Question plan, evaluation | Server only |
| `LLM_MODEL` | Question plan, evaluation | For example `claude-sonnet-5-5` when `LLM_PROVIDER=claude` |
| `DEFAULT_MONTHLY_MINUTES` | Usage | Default allowance for new users, e.g. `60` |
| `MAX_UPLOAD_MB` | Materials | `4` (see the Vercel limit in [04-voice-and-ai.md](04-voice-and-ai.md#material-processing)) |
| `R2_ACCOUNT_ID` | Storage | Cloudflare account ID |
| `R2_ACCESS_KEY_ID` | Storage | Server only |
| `R2_SECRET_ACCESS_KEY` | Storage | Server only |
| `R2_BUCKET` | Storage | Separate buckets for dev and production |
| `MAX_RECORDING_MB` | Recording | `30` (a 20-minute call is about 5 MB) |

## Design rules

1. **No secret in the browser.** Only short-lived voice tokens leave the server.
2. **Every API route checks the user** and that the requested document belongs to them (or that they are an admin).
3. **Validate everything with Zod**: request bodies, and AI JSON output before saving it.
4. **Route handlers stay thin.** Logic goes in `services/` so it can be tested without HTTP.
5. **The server decides time and usage.** The browser's countdown is for display; minutes used are calculated from server timestamps.
6. **Provider code stays in `lib/voice/<provider>/` and `lib/ai/providers/`.** No other file imports a provider SDK directly.
7. **Recordings are private.** The server creates the storage key, and every upload or playback URL is signed, short-lived, and issued only after an ownership check.
