# 04. Voice and AI

This file covers everything that involves an AI model: turning material into a question plan, running the live call, and scoring it afterwards.

> **Verify provider details before building.** Model names, token options, session limits, and prices change often. Everything marked **(verify)** must be checked against the provider's current documentation during the week 2 voice spike, and the result written into this file.

## Overview of AI calls per session

| Step | Model | When | Rough cost (estimate) |
|---|---|---|---|
| Question plan | `LLM_PROVIDER` / `LLM_MODEL` (e.g. Claude Sonnet `claude-sonnet-5-5`) | Session creation | A few cents or less |
| Live call | `VOICE_PROVIDER` / `VOICE_MODEL`: Gemini Live (about $0.12 per 10 min) or OpenAI Realtime (about $0.16 per 10 min with the mini model, about $0.50 with the flagship), from third-party price trackers **(verify)** | During the call | See left |
| Evaluation | `LLM_PROVIDER` / `LLM_MODEL` | After the call | A few cents or less |
| Recording storage | Cloudflare R2 (no AI) | After the call | Very small: about 1–1.5 MB per 5 minutes of audio; check the R2 free tier **(verify)** |

So a 10-minute session should cost roughly $0.15–0.25. Measure the real cost in week 2 and week 11 using the provider dashboards.

## Provider notes

- **Voice:** both Gemini Live and OpenAI Realtime support short-lived client tokens, live transcription, and interruption handling, but option names, session limits, and Bangla quality differ. Fill in the **(verify)** items below separately for each provider, and run the Bangla test on both before choosing the default.
- **Text:** all four LLM providers must return the same Zod-validated JSON for plans and evaluations. Use each provider's structured-output or JSON mode in its adapter. Run the prompt fixtures against every provider the team enables, since output quality differs.

## Material processing

1. **Upload limit: 4 MB.** Vercel functions reject request bodies above about 4.5 MB **(verify)**, so we cap uploads at 4 MB. Larger files would need direct upload to blob storage, which is out of scope.
2. **Extract text**
   - PDF: `pdf-parse` (or `unpdf` if `pdf-parse` has trouble in the serverless runtime).
   - DOCX: `mammoth` (`extractRawText`).
   - Pasted text: used as is.
3. **Clean:** collapse repeated whitespace, remove page numbers and repeated headers or footers where easy, and normalize line breaks.
4. **Reject empty results.** If a PDF gives fewer than about 200 characters, it is probably scanned images. Return `EMPTY_TEXT` and suggest pasting the text. OCR is out of scope.
5. **Split into sections:** by headings when the text has them (lines that are short, title-like, or numbered such as `2.3`), otherwise every ~3,000 characters at a paragraph boundary.
6. **Cap total text at ~200,000 characters** per material and ~300,000 across the materials chosen for one session. This keeps plan generation fast and cheap.

## Question plan generation

**Input to Claude:** mode, language, duration, persona, and the material sections (with headings).

**How many questions:**

| Duration | Viva | Interview |
|---|---|---|
| 5 min | 5 | 3 |
| 10 min | 9 | 6 |
| 20 min | 16 | 10 |

The examiner may not reach every question; that is fine. Unasked questions are marked `asked: false` in the report and do not lower the score.

**Output:** JSON validated with Zod. Use Claude's structured output or tool use to force the shape, and retry once if validation fails.

```json
{
  "questions": [
    {
      "id": "q1",
      "topic": "Normalization",
      "question": "What is normalization, and why do we use it?",
      "difficulty": "easy",
      "expectedPoints": [
        "Organizing tables to reduce redundancy",
        "Avoiding update, insert, and delete anomalies",
        "Done through normal forms such as 1NF, 2NF, 3NF"
      ],
      "sourceSection": "3.1 Normalization"
    }
  ]
}
```

**Prompt rules (plan):**

- Use only facts from the provided material. Never invent facts.
- Order questions from easy to hard, and cover different sections rather than many questions from one section.
- Write questions in the session language. In Bangla sessions, keep technical terms in English where students normally use them (for example "normalization", "primary key").
- **Viva mode:** factual and conceptual questions, with at least a third asking "why" or "how".
- **Interview mode:** using the CV and job description, mix behavioral ("Tell me about a time…"), technical (skills listed in the job description), and CV-based questions. Expected points describe what a strong answer includes (for example a clear situation, action, and result).
- Each question must be answerable aloud in about 1 minute.

Store the prompt templates in `src/lib/ai/prompts/` as plain TypeScript functions, so they are versioned in git and easy to review.

## Examiner instructions

The instructions given to the live voice model are built from the plan by `buildExaminerInstructions(session, plan)`.

**Template outline:**

```text
You are a {persona} conducting a {mode} practice session with a university student.
Speak only in {language}. Keep technical terms in English if the student uses them.
The session lasts {minutes} minutes.

How to behave:
- Greet the student in one short sentence, then ask the first question.
- Ask one question at a time. Keep each turn under 3 sentences.
- Wait for the student to finish. Do not lecture or give long explanations.
- If an answer is partly correct, ask one short follow-up about the missing part, then move on.
- If the student says they don't know, give a one-line hint once, then move on.
- Never tell the student their score. You may say "okay" or "good" briefly.
- Stay within the topics below. If the student asks about something else, say it is
  outside this session's material and return to the questions.
- When you receive the message "ONE_MINUTE_LEFT", finish the current question, then
  close politely with a one-sentence recap.

Questions, in order:
1. [{topic}] {question}
   Key points to listen for: {expectedPoints}   <-- only if instructions stay server-side
2. ...
```

**Keeping expected points private (checked 2026-11-08):** with Gemini Live (`gemini-3.8-live`) the instructions locked into the token cannot be overridden by the browser: a client that connected with its own system instruction was ignored and the server's instruction was followed. The browser never receives the instructions. We still leave the expected points out, because a student could try to talk the examiner into reading them aloud (not tested).

**Original note:** The expected points help the examiner ask good follow-ups, but they are effectively the answers. Include them only if the instructions are locked into the token on the server and never sent to the browser **(verify whether Gemini Live ephemeral tokens can lock the system instruction)**. If they can't, send only topics and questions, and rely on the evaluation step for scoring.

**Why not give the examiner the whole material?** It makes every turn slower and more expensive, and the examiner only needs the questions. The full material is used for planning and evaluation.

## Live session lifecycle

### Starting

1. Browser calls `POST /api/sessions/{id}/start`.
2. Server sets `startedAt` and `expiresAt` and asks the provider for a short-lived token, configured with:
   - the model from `VOICE_MODEL` **(verify the current real-time model names for Gemini Live and OpenAI Realtime)**,
   - the examiner instructions,
   - audio response with the voice and language for the session **(verify how language is set: native-audio models follow the system instruction; others use a language code)**,
   - input and output **transcription turned on**, so we get text for captions and the transcript **(verify option names)**,
   - token expiry a little after `expiresAt`, and permission to start only one connection **(verify)**.
3. Browser requests the microphone (`getUserMedia` with echo cancellation and noise suppression on), connects with the token, and starts streaming audio.
4. The examiner speaks first.

### During the call

- **How the browser side is built:** `CallController` (`src/lib/call/`) runs the call and has no React in it, so it is unit-tested with a fake voice client and fake timers. The call screen only renders its state. The countdown is calculated from the server's `startedAt` and `expiresAt` compared once with the browser clock, so a wrong browser clock does not change it. Finished turns are sent every 10 seconds in batches of up to 50; a failed batch stays queued and is retried, and a batch the server rejects for good (400/404/409) is dropped. If the connection is lost mid-call, the call is ended as `disconnected` after the turns are saved (automatic reconnecting is not built yet).

- **Captions:** show partial transcription as it arrives; replace with the final text when a turn ends.
- **Transcript sync:** the client gives each finished turn an increasing `seq` and sends turns to `POST /turns` every ~10 seconds and when the call ends. Failed batches stay in a queue and are retried.
- **Interruptions:** handled by the provider. When the provider signals that the examiner was interrupted, stop audio playback immediately.
- **Status indicator:** connecting, live, reconnecting, ended.
- **Mute button:** stops sending microphone audio, without ending the call.
- **Recording indicator:** when the student agreed to recording, a red dot and "Recording" label stay visible during the call.

### Timer and ending

- The countdown is calculated from the server's `expiresAt`, not from when the page loaded.
- At **60 seconds left**, the client sends `ONE_MINUTE_LEFT` as a text message to the examiner.
- At **0 seconds**, the client stops the microphone, disconnects, flushes remaining turns, and calls `POST /end` with `time_up`.
- **Server-side enforcement:**
  - The token expires shortly after `expiresAt`, so a new connection can't be opened.
  - `secondsUsed` is always `min(endedAt, expiresAt) - startedAt`, so a client that stays connected longer is not credited extra time.
  - Turns arriving more than 60 seconds after `expiresAt` are rejected.
  - Whether the provider also cuts an **already open** connection when the token expires **(verify)**. If it does not, the remaining risk is a modified client talking longer at our cost; acceptable for this project, and noted in the risks.
- **Cleanup:** any session still `live` more than 2 minutes after `expiresAt` is ended with `disconnected` and sent to evaluation. Run this check at the start of `GET /api/sessions` and `GET /api/sessions/{id}`, for the logged-in user's own sessions (no cron needed). The same check also closes other stale sessions: a `ready` session older than 24 hours becomes `cancelled`, a `planning` session older than 24 hours becomes `failed` (the status rules do not allow `planning` -> `cancelled`), and a session stuck in `evaluating` for more than 5 minutes becomes `failed`, so the student can press "Retry evaluation". A cron job is optional and not needed for the semester demo.

### Provider session limits (important for 20-minute calls)

Real-time APIs often limit how long one connection or one audio session can last, and may require "session resumption" or context compression to continue **(verify the current Gemini Live limits; earlier documentation mentioned about 15 minutes for audio-only sessions and shorter limits per connection)**.

Plan for it:

1. During the week 2 spike, run one uninterrupted 20-minute call and note when and how it ends.
2. If there is a limit below 20 minutes, implement the provider's resumption method in that provider's `client.ts`: store the resumption handle, reconnect automatically, and show "reconnecting" for a second or two.
3. If resumption is unreliable, limit durations to what works (for example 5 and 10 minutes) and update the proposal's scope with the instructor's agreement.

### Reconnecting after network drops

- On disconnect before time is up: show "Connection lost, reconnecting…", try to resume up to 3 times with short waits.
- If that fails: end the session with `disconnected`, evaluate what was recorded, and tell the student.

## Conversation recording

Saved only when the student ticks "Record and save the conversation" on the new session page (`recordingConsent`).

**What is recorded:** both sides of the call in one file: the student's microphone and the examiner's voice.

**How (in the browser):**

1. Create one `AudioContext` for the call.
2. Route the examiner's audio through a `GainNode` connected to both the speakers (`ctx.destination`) and a `MediaStreamAudioDestinationNode` (the recording mix).
3. Connect the microphone (`createMediaStreamSource`) only to the recording mix, not to the speakers. Echo cancellation on the mic keeps the examiner's voice from being recorded twice.
4. Record the mix with `MediaRecorder`: `audio/webm;codecs=opus` where supported (Chrome, Firefox), otherwise `audio/mp4` (Safari). Check with `MediaRecorder.isTypeSupported()`. Set `audioBitsPerSecond` to about 32,000 (speech quality is fine; about 1.2 MB per 5 minutes).
5. Collect chunks every few seconds (`start(5000)`). If the voice connection reconnects, keep the same recorder running.
6. When the call ends, stop the recorder, build one `Blob`, and upload it.

**Upload (after the call, in the background):**

1. `POST /recording/upload-url` with type and size, then `PUT` the file to the signed URL, then `POST /recording/complete`.
2. Show "Saving recording…" on the end-of-call screen; the report can load at the same time.
3. Retry the upload up to 3 times. If it still fails, mark it `failed` and tell the student; the transcript and report are unaffected.
4. Optional improvement: keep the blob in IndexedDB until the upload succeeds, so a closed tab can retry on the next visit.

**Playback:** the report page asks `GET /recording` for a short-lived URL and plays it in an `<audio>` element. Optional: clicking a transcript turn seeks the player to that turn's `startedAtMs`.

**Storage setup (checked against real R2 on 2026-11-08):** a private Cloudflare R2 bucket per environment (never a public URL), accessed with the S3-compatible API (`@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner`). The bucket needs a CORS rule allowing `PUT` from our app's origins (localhost, Vercel preview, production) **(verify the current R2 CORS and free-tier details)**.

**Privacy:** the bucket is never public; keys are made by the server; all URLs are signed and short-lived; recordings are deleted with the session or account.

## Language handling

| Setting | Effect |
|---|---|
| `en` | Questions, examiner speech, and report in English |
| `bn` | Questions and examiner speech in Bangla, technical terms in English; report feedback in Bangla with technical terms in English |

The uploaded material may be in English while the session is in Bangla. The plan prompt handles this by writing questions in Bangla based on English material.

If the week 2 test shows Bangla is not usable, keep the Bangla option behind a "Beta" label, or remove it and record why.

## Evaluation

Runs after the call (`services/evaluation.ts`).

**Input to Claude:** the plan (questions with expected points), the full transcript in order, the mode, the language, and the relevant material sections (so the evaluator can accept correct answers worded differently from the expected points).

**Output (Zod-validated JSON):**

```json
{
  "overallScore": 72,
  "summary": "You explained the basics of normalization clearly but were unsure about third normal form.",
  "strengths": ["Clear definition of normalization", "Good example of an update anomaly"],
  "improvements": ["Revise the rule for third normal form", "Answer in a structured way: definition, reason, example"],
  "questionResults": [
    {
      "questionId": "q1",
      "asked": true,
      "score": 8,
      "coveredPoints": ["Organizing tables to reduce redundancy", "Avoiding update anomalies"],
      "missedPoints": ["Done through normal forms such as 1NF, 2NF, 3NF"],
      "feedback": "Good answer. Mention the normal forms to make it complete."
    }
  ]
}
```

**Prompt rules (evaluation):**

- Match the transcript to questions, including follow-ups.
- Give credit for correct answers in the student's own words, or in Bangla.
- Speech-to-text may contain errors. Do not penalize obvious transcription mistakes; judge the meaning.
- `overallScore` is the average of asked questions' scores × 10. Calculate this in code from `questionResults`, not by the model, so it is always consistent.
- Interview mode: also judge structure and relevance of each answer.
- Feedback must be specific and kind, with at most 2 sentences per question.

**If evaluation fails** (timeout, invalid JSON twice): set status `failed`, keep the transcript, and show a "Retry evaluation" button. If the student gave no answers at all, no AI call is made: the report is saved with score 0 and a short note.

**How it starts:** `POST /end` calls `after()` (Next.js) to run `evaluateSession` once the response is sent. `after()` runs within the route's maximum duration, and it works the same on a self-hosted Node server.

**Function time limit:** evaluation of a 20-minute transcript may take 20–60 seconds. Check the Vercel function maximum duration for our plan **(verify)** and set `maxDuration` on the route accordingly.

## Speaking metrics (optional feature)

Calculated in code from the student's turns, no AI needed:

- **Words per minute:** student words ÷ student speaking time.
- **Filler words:** count from a list (`um`, `uh`, `like`, `you know`, `actually`, and Bangla fillers such as `মানে`, `ইয়ে`). Treat as approximate, because transcription often drops fillers.
- **Long pauses:** gaps of more than 5 seconds between the end of an examiner turn and the start of the student's answer.

## Cost and usage controls

- Every user has a monthly allowance (default 60 minutes). The period resets when `now > periodStart + 1 month` (checked whenever usage is read; no cron needed).
- `POST /api/sessions` and `/start` both refuse if remaining minutes are less than the chosen duration.
- Rate limits: 10 session creations per hour per user; 20 uploads per hour per user.
- Set billing alerts on every provider account the team uses (for example at $10 and $25).
- Log for every session: provider, model, `secondsUsed`, and Claude token counts for plan and evaluation. The admin usage endpoint sums these. It estimates the cost only from prices the team puts in `.env` (`COST_VOICE_USD_PER_MINUTE`, `COST_LLM_INPUT_USD_PER_MTOK`, `COST_LLM_OUTPUT_USD_PER_MTOK`); no price is built in.

## Prompt quality checklist

Keep a folder `tests/fixtures/materials/` with 3–4 real study materials (one CV + job description). Before changing any prompt:

1. Generate plans for each fixture and read them.
2. Run a recorded or typed transcript through evaluation and compare with a team member's own judgment.
3. Note the change and the result in the pull request.

## Real-API findings (2026-11-08, Gemini, from Node and the real app; no browser yet)

Tested with our own token code and the real `/start`, `/turns`, `/end`, `/report` routes. Models available to our key at that date and tested: voice `gemini-3.8-live` and `gemini-2.5-flash-native-audio-latest`; text `gemini-3.5-flash-lite`. **Always read the model names from `.env`; never hardcode them** (for example `gemini-2.5-flash` was already refused for new keys).

| Finding | Result |
|---|---|
| Token creation, and a client connecting with the locked settings | Works. Audio comes back as `audio/pcm;rate=24000`; transcription arrives in small pieces for both speakers |
| Does the examiner speak first? | **No.** It waits. The client sends `START_NUDGE` after connecting (`src/lib/voice/messages.ts`) |
| Time to first audio after the nudge | 0.64 s to 0.86 s (`gemini-3.8-live`), 1.8 s (`gemini-2.5-flash-native-audio-latest`) |
| One-minute notice | A bare `ONE_MINUTE_LEFT` was read as "time is up" by one model and ignored by the other. The message now says what to do (`ONE_MINUTE_MESSAGE`); both then wrapped up with a recap |
| Bangla | Works on both models, natural Bangla, technical terms kept in English |
| Instructions locked in the token | Yes, the browser cannot override them (see above) |
| Text sent during the call | `sendRealtimeInput({ text })` works |
| Question plan (`gemini-3.5-flash-lite`) | 2.6 to 4 s; exact question count, easy to hard, grounded in the material's headings; English, Bangla and interview mode checked |
| Evaluation (`gemini-3.5-flash-lite`) | About 6 s; a strong transcript scored 100, a weak one 33, a skipped question was marked not asked; the score is calculated in code |
| `gemini-3.8-flash` as the text model | Too slow here: 36 s for a tiny request because of thinking, and our 60 s timeout was hit on the plan prompt |

**Real browser check (Playwright, real Chromium, fake microphone fed with a spoken answer made by Gemini text-to-speech):** the call screen connected with the real token, the AudioWorklet streamed the student's voice, Gemini transcribed it word for word, the browser saved the student and examiner turns through `/turns`, the call ended, and the report was produced (`pnpm e2e:ai`, see CLAUDE.md). The one-minute notice and the automatic end at zero have only run under unit tests, because that run lasts about 45 seconds.

**Still unknown:** whether a 20-minute call holds (connection limits, session resumption), real microphone audio quality and echo, behavior in a browser, and Claude as the text provider (not tested: no Claude key yet).

**Evaluation prompt, tightened after two real findings.** (1) A student who said something wrong still got partial credit when the examiner's follow-up supplied the right phrase. (2) In a real browser call the call ended right after the examiner asked question 2, yet the evaluator scored question 2 as 10/10 by filling the answer in from the expected points. The prompt now says: a question counts as asked only if the student answered it; judge only the student's own words; never fill in an answer from the plan or material; points only the examiner said earn nothing. Result on the fixtures: strong student 100 (unchanged), weak student 13 (was 33), unanswered question not counted.

## OpenAI adapters (2026-11-08, written from the docs, not yet run with a real key)

Set `VOICE_PROVIDER=openai` and/or `LLM_PROVIDER=openai`, the keys and the model names in `.env.local`; nothing else changes. Checked against the OpenAI docs with Context7 on 2026-11-08.

| Part | How it works |
|---|---|
| Text (`src/lib/ai/providers/openai.ts`) | `POST /v1/chat/completions` with `response_format: json_schema` (strict when the schema allows it), `max_completion_tokens`, one retry for network errors, 429 and 5xx, our own Zod check of the answer, a refusal is not retried. Plain `fetch`, no SDK |
| Voice token (`src/lib/voice/openai/server.ts`) | `POST /v1/realtime/client_secrets` returns a key (`ek_...`) that lasts 120 seconds (only the connection has to start in that time). The model, instructions, 24 kHz PCM audio, server VAD with interruption and the input transcription (model from `OPENAI_TRANSCRIBE_MODEL`, default `gpt-transcribe`, language hint `en` or `bn`) are sent with the request |
| Browser (`src/lib/voice/openai/client.ts`, `protocol.ts`, `audio-io.ts`) | WebSocket `wss://api.openai.com/v1/realtime?model=...` with the key as the subprotocol `openai-insecure-api-key.<key>`; audio as base64 PCM in `input_audio_buffer.append` and `response.output_audio.delta`; the examiner is started with a text message plus `response.create`; the one-minute notice uses the same call |
| Turns | The student's transcript arrives asynchronously, possibly after the examiner has begun replying, so turns are kept per conversation item and handed out in conversation order (`protocol.ts`), not arrival order |
| Interruption | On `input_audio_buffer.speech_started` playback stops at once and `conversation.item.truncate` tells the server how many milliseconds were really heard |

**Still to verify with a real key** (the code is unit-tested with fakes only): the exact Realtime model names your account can use; that the browser's WebSocket accepts the subprotocol key; Bangla quality and transcription accuracy; that `audio.input.format` is accepted in the client-secret request; the one-minute message behaviour; cost per 10-minute call. `keepsInstructionsOnServer` stays `false` (the docs say a client can override session settings), so the expected answers stay out of the instructions.

### OpenRouter (text only, 2026-11-08)

`LLM_PROVIDER=openrouter` uses the same code as the OpenAI text adapter (`providers/chat-completions.ts`), with `https://openrouter.ai/api/v1/chat/completions`, `max_tokens` instead of `max_completion_tokens`, and `provider: { require_parameters: true }` so a request is never routed to a provider that ignores the JSON schema. A provider failure that OpenRouter returns inside a `200` answer (`finish_reason: "error"` or a bare `error` object) is handled: 5xx-like codes are retried once, others fail at once. Pick a model that lists `structured_outputs` on openrouter.ai/models; with none, requests fail with `AI_PROVIDER_ERROR` (the server log says "No endpoints found"). Unit-tested with a fake `fetch`, **and run for real on 2026-11-08** with `mistralai/mistral-nemo` (about $0.06 per million tokens, listed with `structured_outputs`): the plan prompt gave 5 valid questions for 5 minutes (English) and valid Bangla questions (the model adds an English gloss in brackets, so check Bangla quality with a stronger model); the evaluation prompt on the three transcript fixtures gave overall scores 100 (strong), 5 (weak) and 95 (two answered well, three not asked, so only the asked ones count); a model that does not exist fails cleanly with `502 AI_PROVIDER_ERROR`; token usage is reported. Plan call: about 380 input and 530 output tokens; evaluation: about 800 input and 450-500 output tokens.
