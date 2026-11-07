# 07. Subscriptions and Billing

> **STATUS: FUTURE PHASE. NOT part of the semester project.** The semester version runs locally with no payments and no hosting. This file is kept so the project can become a paid SaaS (on a VPS with a real domain, or Vercel) later without re-planning. Do not build anything here during the semester, and ignore the week numbers in the roadmap table below until then.

MockTalk is built as a production SaaS: general users pay a monthly or yearly subscription, paid through **Stripe**. This file covers plans, how Stripe connects to our data, the new routes, webhook rules, security and legal items, and where the work fits in the roadmap.

> **Scope note.** The submitted proposal ([ProjectProposal.md](../ProjectProposal.md)) has no payments. Subscriptions are added at the owner's request. Tell the instructor if the course grade depends on the proposal scope, and use the cut list in [05-roadmap.md](05-roadmap.md) if the semester falls behind: the course demo works with the Free plan alone.

> **Verify before building.** Stripe API shapes change. Everything marked **(verify)** must be checked against current Stripe docs when the code is written (use Context7, per CLAUDE.md). Items below were checked once against the Stripe docs on 2026-11-07.

## Key decisions

| Decision | Choice | Why | Revisit when |
|---|---|---|---|
| Payment gateway | Stripe | Chosen by the owner | **Stripe is not available to the account owner's country (see [Open questions](#open-questions))** |
| Payment page | **Stripe Checkout** (hosted by Stripe), `mode: "subscription"` | We never touch card data (PCI scope stays minimal); no payment form to build | Never for the MVP |
| Managing a subscription | **Stripe Customer Portal** (update card, change plan, cancel, invoices) | No billing UI to build | Portal cannot express a plan rule we need |
| Source of truth | **Stripe**. We keep a local copy of the subscription state, updated by webhooks | Cards, renewals, and failed payments happen outside our app | Never |
| Plans and limits | Defined **in code** (`src/lib/billing/plans.ts`); Stripe holds only prices | Limits change with the code, and tests can read them | Plans become editable by admins |
| Stripe SDK | Imported **only** in `src/lib/billing/stripe.ts` | Same rule as the AI providers; tests use a fake | Never |
| Webhook work | Done **inside the webhook request** (a few database writes), not in a queue | It is fast; Stripe retries failures; see [Background work](#background-work) | Webhook processing becomes slow |

## Plans (proposal, to be decided by the owner)

Real cost per minute of practice is about **$0.015–0.025**, from the estimates in [04-voice-and-ai.md](04-voice-and-ai.md) ($0.15–0.25 per 10-minute session; measure in Week 10). Prices must stay well above that, plus Stripe fees **(verify)**. **Prices are left blank on purpose: the owner decides them.**

| | Free | Starter | Pro |
|---|---|---|---|
| Price per month / per year | $0 | _TBD_ | _TBD_ |
| Practice minutes per period | 10 | 120 | 400 |
| Session lengths | 5 and 10 min | 5, 10, 20 min | 5, 10, 20 min |
| Stored materials | 3 | 20 | 100 |
| Audio recording kept for | 7 days | 90 days | 1 year |
| Languages and modes | English, Bangla, viva, interview | same | same |
| Cost to us if fully used (about) | $0.15–0.25 | $1.80–3.00 | $6.00–10.00 |

- **Every account starts on Free.** There is no card at sign-up, and the Free minutes let people try the product.
- A **free trial** of a paid plan is optional (Stripe supports it in Checkout). Decide in [Open questions](#open-questions).
- **Unused minutes do not carry over** to the next period.
- All limits live in one place:

```ts
// src/lib/billing/plans.ts (sketch)
export type PlanId = "free" | "starter" | "pro";

export interface Entitlements {
  plan: PlanId;
  minutesPerPeriod: number;
  allowedDurationsSec: readonly (300 | 600 | 1200)[];
  maxMaterials: number;
  recordingRetentionDays: number;
}
```

- Services never read a user's `plan` and compare strings. They call `getEntitlements(user)` and use the result. This replaces reading `monthlyMinuteAllowance` directly (see [02-data-model.md](02-data-model.md)): the allowance now comes from the plan, and an admin can still override it per user with `allowanceOverrideMinutes`.

## Data model changes

Add to `users` (update [02-data-model.md](02-data-model.md) when implementing):

| Field | Type | Notes |
|---|---|---|
| `billing.stripeCustomerId` | string | **Unique sparse index**. Created the first time the user starts Checkout |
| `billing.plan` | `"free" \| "starter" \| "pro"` | Default `free`. Set only from Stripe data |
| `billing.interval` | `"month" \| "year"` | Optional |
| `billing.stripeSubscriptionId` | string | Optional |
| `billing.status` | Stripe status string | `active`, `trialing`, `past_due`, `canceled`, `unpaid`, `incomplete`, … |
| `billing.currentPeriodStart` / `currentPeriodEnd` | Date | From Stripe; these are the usage period for paid plans |
| `billing.cancelAtPeriodEnd` | boolean | The user cancelled but the paid time has not run out |
| `allowanceOverrideMinutes` | number | Optional, set by an admin; beats the plan |

New collection **`stripeEvents`**: `{ eventId (unique), type, processedAt }`, with a TTL index of 30 days. It makes webhook handling safe to repeat.

**Usage period:** for paid plans it is Stripe's `currentPeriodStart`..`currentPeriodEnd`. When Stripe reports a new period, set `secondsUsedThisPeriod = 0`. For the Free plan it stays a calendar period from `periodStart`, reset on read (the logic in [04-voice-and-ai.md](04-voice-and-ai.md#cost-and-usage-controls)).

## Subscription status and access

| Stripe status | What the user can do |
|---|---|
| `active`, `trialing` | Paid plan limits |
| `past_due` (a payment failed, Stripe is retrying) | Keep paid access, show a "Fix your payment method" banner with a Portal link |
| `unpaid`, `canceled`, `incomplete_expired` | Free plan limits |
| `incomplete` (first payment not completed) | Free plan limits |
| Cancelled with `cancelAtPeriodEnd` | Paid until `currentPeriodEnd`, then Free |

- How long Stripe retries failed payments, and what status it ends in, is set in the Stripe Dashboard (Billing settings) **(verify)**. Choose it before launch.
- **Downgrade never deletes data.** A user over a Free limit (for example 10 materials on Free) keeps what exists but cannot add more until under the limit. Recordings past the new retention are removed by the retention cleanup, with a warning shown beforehand.
- **Upgrade** applies the new limits immediately and keeps `secondsUsedThisPeriod`. Stripe handles proration of the price **(verify)**.

## Flows

1. **Subscribe:** pricing page → `POST /api/billing/checkout` → redirect to Stripe Checkout → success page → webhook updates the user. The success page shows "Activating…" and polls `GET /api/billing` until the plan changes (the webhook may arrive a few seconds after the redirect).
2. **Manage or cancel:** "Manage subscription" → `POST /api/billing/portal` → redirect to the Customer Portal → return to the app.
3. **Renewal:** Stripe charges, sends `invoice.paid`, and the sync sets the new period and resets usage.
4. **Failed payment:** Stripe sends `invoice.payment_failed`, status becomes `past_due`, the banner appears, and Stripe emails the customer if enabled in the Dashboard **(verify)**.
5. **Delete account:** cancel the Stripe subscription immediately, then delete the user's data (extend the account-deletion service in Week 9). Keep Stripe's own invoice records, which Stripe retains by law. State this in the privacy policy.

## API routes (add to [03-api-spec.md](03-api-spec.md))

| Method and path | Auth | Purpose | Body | Response |
|---|---|---|---|---|
| `GET /api/billing` | user | Current plan, status, usage, period end | none | `{ plan, status, interval, minutesLeft, periodEndsAt, cancelAtPeriodEnd, entitlements }` |
| `POST /api/billing/checkout` | user | Start a subscription | `{ plan: "starter" \| "pro", interval: "month" \| "year" }` | `{ url }` (redirect to it) |
| `POST /api/billing/portal` | user | Open the Customer Portal | none | `{ url }` |
| `POST /api/webhooks/stripe` | **none** (the Stripe signature is the check) | Receive Stripe events | raw Stripe event | `200 { received: true }` |

- `/api/webhooks/stripe` is the **only route allowed without a logged-in user**. It must verify the signature. Add it to the exceptions in CLAUDE.md rule 2 when it is built.
- `checkout`: reject if the user already has an active paid subscription (`409 INVALID_STATUS`; send them to the Portal to change plan). The `plan` and `interval` are mapped to a Stripe Price ID **on the server** from environment variables; the browser never sends a price ID. Put our user id in `client_reference_id` and in the subscription `metadata`, create or reuse the Stripe customer, and set `success_url` and `cancel_url` from `APP_URL`.
- `portal`: `409 INVALID_STATUS` if the user has no `stripeCustomerId`.
- New error code: `PLAN_LIMIT` (**403**) when a request exceeds the plan (a 20-minute session on Free, a fourth material on Free). `NO_MINUTES_LEFT` (**402**) stays for running out of minutes. The response says which limit and offers an upgrade.

## Webhook rules

Events to handle:

| Event | Action |
|---|---|
| `checkout.session.completed` | Save `stripeCustomerId` (found through `client_reference_id`), then sync the subscription |
| `customer.subscription.created` / `updated` / `deleted` | Sync the subscription |
| `invoice.paid` | Sync the subscription; if the period changed, reset usage |
| `invoice.payment_failed` | Sync the subscription (status becomes `past_due`) |

All other events return `200` and are ignored.

1. **Use the raw body.** In a route handler read `await req.text()` and pass it, with the `stripe-signature` header and `STRIPE_WEBHOOK_SECRET`, to `stripe.webhooks.constructEvent`. Parsing JSON first breaks the signature. A bad signature returns `400`.
2. **Do not trust event order.** `checkout.session.completed` and `invoice.paid` can arrive in either order. So every handler does the same thing: take the subscription id from the event, **fetch the current subscription from Stripe**, and write the whole result to the user (an upsert). The result is the same whichever event arrives first, and repeating it is harmless.
3. **Be idempotent.** Insert `event.id` into `stripeEvents` (unique). If it already exists, return `200` without doing anything.
4. **Answer fast.** Do the database writes, then return `200`. If our own database write fails, return `500` so Stripe retries later. How long and how often Stripe retries is in its docs **(verify)**.
5. **Map the user** by `stripeCustomerId`, falling back to `client_reference_id` or `metadata.userId`. Never by email.
6. **Field names changed in recent API versions.** For example an invoice's subscription is found under `invoice.parent.subscription_details.subscription` in the current docs, not `invoice.subscription` **(verify the API version we pin)**. Pin the Stripe API version in code.
7. Never log the full event body (it contains customer data). Log the event id, type, and our user id.

## Where billing touches the existing plan

| Existing item | Change |
|---|---|
| Week 3 `GET /api/me` | Also return `plan` |
| Week 5 `POST /api/sessions` | Check `getEntitlements`: duration allowed (`PLAN_LIMIT`), minutes left (`NO_MINUTES_LEFT`) |
| Week 4 `POST /api/materials` | Check `maxMaterials` (`PLAN_LIMIT`) |
| Week 5 usage reset | Use the Stripe period for paid users |
| Recording retention | A cleanup removes R2 files and records older than the plan's retention (lazy check, same style as other cleanup) |
| Week 9 account deletion | Cancel the Stripe subscription first |
| Week 10 admin | Show plan and status in the users table; allow `allowanceOverrideMinutes` |
| `.env.example` and Vercel | Add the Stripe variables below when used (CLAUDE.md rule 1) |

## Environment variables

| Variable | Notes |
|---|---|
| `STRIPE_SECRET_KEY` | Server only. **Test key** in development and previews, **live key** only in production. Prefer a restricted key **(verify)** |
| `STRIPE_WEBHOOK_SECRET` | Different for each webhook endpoint and for the Stripe CLI |
| `STRIPE_PRICE_STARTER_MONTHLY`, `STRIPE_PRICE_STARTER_YEARLY`, `STRIPE_PRICE_PRO_MONTHLY`, `STRIPE_PRICE_PRO_YEARLY` | Price IDs created in the Stripe Dashboard (separate for test and live mode) |
| `APP_URL` | Public base URL, used for Checkout and Portal return URLs |

Checkout and the Portal are hosted by Stripe, so **no publishable key and no Stripe script are needed in the browser** for this design. The server returns a URL and the browser redirects.

## Local development and testing

- Use Stripe **test mode** only. Test card numbers are in Stripe's docs.
- **Stripe CLI** forwards real test events to the local app: `stripe listen --forward-to localhost:3000/api/webhooks/stripe`. It prints the `whsec_…` secret to put in `.env.local`. `stripe trigger <event>` sends sample events. The CLI can run on the host, or later as an optional Docker Compose service.
- **Automated tests never call Stripe.** They use a fake billing provider behind `src/lib/billing/stripe.ts`. Required tests:
  - webhook with a bad signature → 400, a repeated event id → ignored, events out of order → same final state, unknown event → 200, our DB error → 500;
  - `checkout`: 401, 400 (bad plan), 409 (already subscribed), success returns a URL;
  - `portal`: 401, 409 (no customer);
  - entitlement checks: `PLAN_LIMIT` and `NO_MINUTES_LEFT` per plan, `past_due` keeps access, `canceled` falls back to Free, downgrade keeps data.
- **Manual end-to-end pass in test mode before launch:** subscribe, renew (Stripe test clocks **(verify)**), failed payment, upgrade, downgrade, cancel, delete account.

## Production readiness for a paid SaaS

Billing changes what "deployed" means. The semester plan assumed free tiers; a paid product needs these:

- [ ] **Vercel Pro (or higher), not Hobby.** Hobby is limited to non-commercial personal use (checked in Vercel's fair-use guidelines).
- [ ] **A paid MongoDB Atlas tier with backups**, not the free M0 **(verify what M0 includes)**. Test a restore.
- [ ] A separate **production Stripe account setup** (business details, bank account, live keys, live webhook endpoint, live Prices). Stripe account activation can take time, so start early.
- [ ] **Legal pages before charging anyone:** Terms of Service, Privacy Policy (audio recordings, transcripts, AI providers as processors, Stripe), refund and cancellation policy, and a contact or support email.
- [ ] **Tax:** decide whether to use Stripe Tax or handle tax yourself **(verify requirements for the business location and customer countries)**.
- [ ] **Receipts and emails:** enable Stripe's customer emails (receipts, failed payments). Decide on a transactional email service for the rest (welcome, password reset).
- [ ] Rate limits on register, login, checkout, and session creation (already on the security checklist).
- [ ] **Error tracking and uptime monitoring**, and a Stripe webhook failure alert (Stripe Dashboard shows failed deliveries).
- [ ] Data-protection basics: deletion on request already planned; list sub-processors (Stripe, AI providers, Cloudflare, Vercel, Atlas) in the privacy policy.
- [ ] Spending caps and budget alerts on every AI provider; per-user usage limits already enforced by plans.

## Background work

Billing needs **no queue**. Webhook handling is a few database writes done inside the request, repeats are safe, and Stripe retries failures.

For a production SaaS, **evaluation** is the one task worth a durable background job (paying users, no loss of work when a function is killed, control over AI rate limits). The plan keeps `after()` with a `failed` status and a retry button for the MVP, and adds a **decision gate before public launch** (Week 12): if real evaluations are killed, time out, or hit provider rate limits, add a hosted queue for `evaluateSession` only. Nothing else needs one. This decision is recorded in [01-architecture.md](01-architecture.md) when it is made.

## Roadmap placement

Fits after the core call flow works, so the semester demo does not depend on it.

| Week | Billing work | Track |
|---|---|---|
| 5 | `plans.ts`, `getEntitlements()`, and use it in session and material checks (no Stripe yet; everyone is Free) | A |
| 9 | Account deletion cancels the subscription (stub until Stripe exists) | A |
| 10 | Create Stripe test products and prices; `src/lib/billing/stripe.ts`; `checkout`, `portal`, `GET /api/billing`, webhook and `stripeEvents`; billing data on `users` | A |
| 10 | Pricing page, account/billing page, upgrade prompts on `PLAN_LIMIT`, success page polling, past-due banner | B |
| 11 | All billing tests; Stripe CLI end-to-end pass in test mode; admin shows plan and status | A, B |
| 12 | Decision gate for the evaluation queue; billing security review | All |
| 13 | Live Stripe account and keys, live webhook, legal pages, Vercel Pro, Atlas backups, live-mode smoke test with a real small payment (then refund it) | A, B |

If the semester is short, cut **in this order**: annual prices, free trial, Portal deep links, admin plan editing. Do not cut: signature verification, idempotency, server-side plan checks.

## Open questions

Tick when answered in [TRACK.md](../TRACK.md#open-questions).

- **Is the person or business that will own the Stripe account in a country Stripe supports?** Stripe only onboards businesses in listed countries **(verify the current list)**. If not, a workaround or a different payment provider is needed. This must be answered before Week 10, because it decides whether Stripe is possible at all.
- Final **prices**, plan limits, and whether to offer yearly billing.
- Offer a **free trial** of a paid plan, or only the Free plan?
- **Refund policy** (for example, no refunds after the first week).
- **Tax** handling and the countries we sell to.
- **Grace period** for failed payments (how long `past_due` keeps access).
- Does the instructor accept payments as added scope?
