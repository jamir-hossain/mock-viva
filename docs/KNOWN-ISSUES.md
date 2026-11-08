# MockTalk: known issues and limits

Written 2026-11-08. This list is honest about what is **not finished** and what has **not been verified for real**. For the full checklist see [TRACK.md](TRACK.md). "Verified" below means it was run for real (a real browser, database or provider), not only by unit tests with fake providers.

## Not verified yet (the code exists and is unit-tested)

| Area | State |
|---|---|
| **The live call with a real microphone** | One real Bangla call by a person worked end to end (see above). Not yet checked: English, echo with speakers versus headphones, the one-minute notice, interruption, noisy rooms |
| **Long calls** | A full 5-minute call (the one-minute notice and the automatic end at zero) and a 20-minute call were never run. Whether one Gemini Live connection can last 20 minutes is unknown |
| **OpenAI voice and text, and Claude** | Written from the docs and unit-tested with fakes. No key was available. OpenRouter text is verified with a real key |
| **Bangla speech** | Question plans in Bangla work (text). Spoken Bangla and its captions were not tested by Bangla speakers |
| **Recording against a private R2 bucket** | The storage code ran against a real R2 bucket, but that bucket (`screen-studio`) is **public**. A private bucket is needed before real use; the recording flow in a browser was verified only against a local stand-in |
| **Real cost of calls** | The admin page can add up tokens and minutes; the real price of 10 calls has not been measured |
| **Weak-topic review effect** | The topic scores and the prompt change are tested, but nobody has compared real plans before and after |
| **Postman** | The collection was written but never imported and run |

## Found in the first real call (2026-11-08) and what is still true

- **Speech-to-text noise.** Short sounds were transcribed as `el` and as Hindi words in a Bangla call. Gemini's native-audio models detect the language themselves and have no language setting, so this cannot be prevented, only handled: such turns are not scored or measured and show as "unclear audio". The examiner itself heard the real sound and answered it; its instructions now say to wait and not react.
- **The scoring fix and the new examiner rules have not been through another real call.** Re-running the saved transcript gave 52 instead of 80, which fits what the student said, but the changed examiner behavior (no giving away answers, ignoring noise) needs the next real call to confirm.
- **Speech timing comes from the microphone level.** Without headphones, the examiner's voice leaking into the microphone can count as the student speaking. Echo cancellation is on, so this should be small; it is untested with speakers. A call made before this fix has no timing, and its report says "Not measured".
- **The `crypto.getRandomValues()` console message** appeared once on the first load of a report right after login on the Docker app. It did not return on a cold server or on later loads; it only exists in dev mode and nothing renders wrongly.

## Roles, costs and the admin dashboard (2026-11-08)

- **Examiners have no features of their own yet.** An owner can add examiner accounts, but for now they use the student app. Their own plan and tools come later. There are no pricing plans at all yet (that is the future billing phase).
- **Owners have no student pages.** An owner is sent to the admin dashboard from every student page, so an owner cannot practice with the same account (use a student account for that). Owners also have no account page; the last active owner cannot delete their account.
- **An owner chooses the examiner's first password** and passes it on. There is no password change or reset by email yet, for anyone.
- **The cost of a conversation is an estimate for the voice part.** The call length is exact, and Gemini bills the audio the model hears and speaks. How long the examiner spoke is estimated from its words (2.5 words a second), so the voice cost can be off by a few tens of percent. Exact token counts from the provider would be better and are not captured yet. The plan and scoring parts use the real token counts.
- **Prices are built in** for the two models in use, copied from the Gemini pricing page on 2026-11-08, and must be updated by hand when the provider changes them (or set `COST_*` in `.env`). A model with no known price shows as "not priced" and is left out of the totals. Failed scoring attempts are not billed to the conversation, because their token counts are never returned.

## Limits and decisions

- **A dropped call is not resumed.** If the connection is lost, the call ends as `disconnected`, the saved turns are scored, and the student starts a new session. Reconnect and session resumption were left out ("if needed" in the plan) until the long-call test shows they are.
- **Evaluation runs inside the app server**, not in a job queue. If the server restarts during scoring, the session shows *Retry report* after a few minutes; nothing is lost.
- **Speaking metrics are approximate.** The pace and pauses are worked out from when transcript pieces arrived. Gemini sends audio faster than real time, so its timings are estimates (the long-pause count assumes the examiner speaks at about 2.5 words a second). The metrics never change the score.
- **One score per question is the AI's judgment.** Students can flag a score; an administrator reviews the list, but nothing re-scores automatically.
- **The PDF report** is produced by the browser's print window, not by a server route, so Bangla text is drawn correctly. It needs a browser with a print dialog.
- **No Content-Security-Policy header.** The call page connects from the browser to the voice provider and to R2, and a wrong policy would break the call. The other security headers are set.
- **Rate limits** are configurable (`REGISTER_LIMIT_PER_HOUR`, `LOGIN_LIMIT_PER_15_MIN`, `UPLOAD_LIMIT_PER_HOUR`). The Docker setup raises the sign-up limit to 500 an hour, because everyone reaches it from one Docker address (found when the browser tests, which each sign up a user, were stopped by the default of 20). Sign-up limits use the address in `X-Forwarded-For`. Without a trusted proxy in front, that header is set by the client, so the limit is only a brake on casual abuse.
- **Auth.js is a beta** (`next-auth@5.0.0-beta`). It is pinned; confirm that the team accepts that.
- **Next.js keeps the page you leave in memory (hidden) for a while.** Values typed into a form can stay in the page after you navigate away until it is reloaded. The delete-account form clears its password first; other forms keep nothing secret.
- **Usage credits** are the monthly minute allowance only. Buying more minutes, plans and payments belong to the future billing phase (see [07-subscriptions-and-billing.md](dev-plan/07-subscriptions-and-billing.md)) and are not built.
- **Material extraction** reads PDF and DOCX text only. Scanned PDFs are refused with a message (no OCR); paste the text instead. Files are limited to 4 MB, 300 PDF pages, and a safe expanded size for DOCX.
- **Dev-mode log noise:** the Docker app runs `next dev`; a production build (`pnpm build && pnpm start`, which also needs `AUTH_TRUST_HOST=true`) is available but is not what the Docker setup runs.

## What was checked for real

A real MongoDB replica set for every multi-document write; real Gemini for plans, calls and scoring; real OpenRouter for plans and scoring; real R2 for the storage code; a real Chromium on the Docker app for the pages (desktop and phone width, with an automatic accessibility scan); a production build checked for secrets in the browser bundle. Details and dates are in the verification log at the top of [TRACK.md](TRACK.md).
