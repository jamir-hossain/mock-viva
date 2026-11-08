# MockTalk: running the demo

How to set up the presenting laptop from nothing, what to check before you go on, a script for the demo, and what to do if something fails. Everything here runs locally with Docker; there is no hosted version.

## 1. Set up from scratch

On the presenting laptop, in the project folder:

```bash
# Keys and settings (git-ignored file). Copy the template and fill it in; see .env.example for each line.
cp .env.example .env.local
openssl rand -base64 32      # paste after AUTH_SECRET=
# Fill in VOICE_* and LLM_* with real keys, and these passwords:
#   SEED_ADMIN_PASSWORD, SEED_STUDENT_PASSWORD

# A clean database. This DELETES the local data on purpose (accounts, materials, sessions).
docker compose down -v
docker compose up --build -d

# Wait until the app answers, then create the indexes and the two accounts (owner and demo student)
docker compose exec app pnpm db:indexes
docker compose exec app pnpm db:seed
```

Open <http://localhost:3000>. The seed creates:

| Account | Email | Password |
|---|---|---|
| Owner (admin dashboard) | `admin@mocktalk.local` | `SEED_ADMIN_PASSWORD` |
| Demo student | `student@mocktalk.local` | `SEED_STUDENT_PASSWORD` |

### An account for the instructor

Make one more student with its own email and password, and give it as many minutes as the demo needs:

```bash
docker compose exec \
  -e SEED_STUDENT_EMAIL=instructor@mocktalk.local -e SEED_STUDENT_PASSWORD='choose-one' \
  app pnpm db:seed
```

(`db:seed` skips emails that exist, so the owner and demo student are left alone.) Examiners are added by the owner on **Admin → Users → Add an examiner**. The monthly allowance is `DEFAULT_MONTHLY_MINUTES` (60 if empty). To change one person's allowance, log in as the admin, open **Admin**, and edit the number next to their name.

### Optional: saving call recordings

Needs a **private** Cloudflare R2 bucket: follow [.context/r2-guide.md](../.context/r2-guide.md). Without it everything works; the "Save the audio recording" box just reports that storage is not available.

## 2. Prepare before the day

- Log in as the demo student and **add one material in advance** (for example `tests/fixtures/sample-notes.txt`, or a real lecture PDF). Uploading during the demo wastes time.
- Make **one finished session** beforehand (a 5-minute viva) so the report, history and progress pages have something to show. If you want a longer one in the report, run a 10-minute call.
- Check the internet at the venue. The voice and text AI both need it; `localhost` is allowed to use the microphone, but a phone on the same Wi-Fi would need HTTPS.
- Use **headphones**. Without them the examiner's voice can leak into the microphone.
- Check the balance on each AI provider account and that its billing alert is set.
- Run the automatic checks once: `docker compose exec app pnpm lint && docker compose exec app pnpm typecheck && docker compose exec app pnpm test`.
- Record a **backup video** of the whole flow (see below) in case the network or a provider fails during the demo.

## 3. A script for about 8 minutes

1. **Landing page** (`/`): what it is, the privacy note. Click *Get started* only if you want to show sign-up; otherwise log in as the demo student.
2. **Materials**: open the material you added. Show that the text was extracted and can be corrected.
3. **New session**: choose the material, mode **viva**, language **English**, **5 minutes**, an examiner style (try *Strict professor*), and tick the recording box if R2 is set up. Press the button and wait 10 to 30 seconds while the AI writes the question plan.
4. **The call**: press *Start call* and allow the microphone. Answer the first question aloud; show the live captions and the countdown. Interrupt the examiner once to show it stops. Press *End call* (do not wait five minutes).
5. **Report**: the score arrives in under a minute. Show the score, strengths, question by question results, **How you spoke**, the recording player (if saved), and open the transcript. Press **Download as PDF** to show the print view.
6. **Dispute**: on one question press *Disagree with this score?* and send a short comment.
7. **Bangla**: start a second 5-minute session with language **Bangla** (the plan is written in Bangla; speak Bangla to the examiner).
8. **Progress and history**: show the score chart and the weak topics. Mention that weak topics come back in the next plan for the same material.
9. **Admin dashboard** (log in as the owner in a private window; it opens on its own dashboard): usage cards, **AI costs** (what each conversation cost, including the one you just made), the dispute you just made, **Users** (add an examiner, disable an account, change a role, set an allowance).

## 4. If something fails

| Problem | What to do |
|---|---|
| No internet, or a provider is down | Show the **backup video**, then walk through the report and history of the session you made earlier |
| The microphone does not work | Check the browser's site permission for `localhost:3000`, and that the right input device is chosen. Reload the call page |
| The call connects but no voice comes back | Check the provider balance and the key. A wrong key shows "The voice service is unavailable" when you press *Start call* |
| The question plan fails ("AI service") | Press the button again; a transient network error is retried once automatically. Check `LLM_*` |
| A report stays on "Preparing your report" | After a few minutes it shows a *Retry report* button (answers are saved) |
| The app shows a server error right after `docker compose up` | Wait for the *Ready* line in `docker compose logs -f app`. If it keeps failing, see the troubleshooting list in [.context/docker-guide.md](../.context/docker-guide.md) |
| "Too many attempts. Try again in N minutes" when people sign up | Sign-ups are limited per address (20 an hour), and everyone on the demo laptop shares one address. The Docker setup raises it to 500; if you run without Docker, set `REGISTER_LIMIT_PER_HOUR` in `.env.local`. After changing `docker-compose.yml`, run `docker compose up -d` to apply it |
| You need a fresh start | `docker compose down -v`, then repeat section 1 (this deletes all data) |

## 5. Recording the backup video

Run the full script above once with a screen recorder on (the microphone and the system audio both on, so the examiner is heard). Keep it under 8 minutes and save it next to the slides, outside the repository.
