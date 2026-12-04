# 0004: Budget and spend guard

Status: Accepted (2026-12-04, Mariya). Updated 2026-12-04 (Mariya): owner budget is not a hard ceiling (O1), alert-only Azure backstop (O3), visitor quota counts Azure tokens (O4), ledger upsert, live settle and grace (Review A R5, R6, R9, R15).

## Context

The spec planned about $40/month in total. "Record cost after each call, stop when the sum reaches the cap" has a race (concurrent requests all pass at $39) and lets long calls spend after the check. Anyone can sign in, so per-user quotas alone fail (many accounts). Azure has no hard spend limit.

Owner guidance (2026-12-04): the app is mainly for Mariya; it must be production ready for the portfolio, and costs are OK. The cap and the visitor pool are a safety net against runaway bills and demo abuse, not a reason to lower quality for her use.

## Options

- Budgets: (a) one $40 cap shared with visitors; (b) owner budget (default $34), visitor pool $5; (c) visitors get drills only.
- Guard: (a) sum of after-the-fact estimates; (b) atomic reserve-then-settle in Postgres; (c) Redis counters.

## Decision

Budgets (b) and guard (b).

- `SpendLedger`: one row per month and budget (`owner`, `visitor`), with `cap`, `reserved`, `spent`. Caps are config values.
- **Owner budget (O1):** $34 is the default, not a hard ceiling. Mariya may raise it in config whenever she wants ("costs are ok"); the total may then pass $40. The **visitor pool of $5 is a hard limit**.
- Before any paid call, in one transaction: create the month's row if missing (`INSERT ... ON CONFLICT (month, budget) DO NOTHING`, cap from config), then reserve the worst case in one statement: `UPDATE ... SET reserved = reserved + $x WHERE month = $m AND budget = $b AND reserved + spent + $x <= cap RETURNING ...`. No row returned means refuse.
- After the call, settle (`spent += actual`, `reserved -= x`) and write a `UsageEvent` (`provider`, `units`, `estimatedCost`, `actualCost`, `reservationId`, `status`, `providerRequestId`). The daily cron releases stale reservations; on Hobby it runs at an imprecise time, so up to a day of reserved visitor pool can stay blocked (accepted).
- Estimates: Claude exact from `usage`; TTS exact from characters; Azure token reserved as 10 minutes of speech (the token's lifetime), settled to the client-reported duration capped at 10; live calls reserve `(limit + grace) minutes x max rate`, settled from the call's duration x a configured per-minute rate (exact for GPT-Live, an estimate for realtime-mini; the server does not watch the call, so there is no `response.done` usage).
- Enforcement points (every place money is spent): `/api/speech/token`, `/api/tts`, `/api/turns`, `/api/realtime/calls`, mock report job start (triggered by `POST /api/mock/[id]/transcript`).
- The owner gets a warning at 75% of her budget. Reaching it blocks new paid work with a clear message; Mariya raises her budget in config rather than lowering quality.
- Visitors: global pool plus per-visitor daily quotas counted in Azure scoring tokens, answers and repeats alike (0005). When the pool is used up: "Demo budget used up this month."
- Provider backstops: Anthropic and OpenAI on prepaid credits with auto-recharge off (the real hard stop). Azure is postpaid and its budgets only alert: an Azure budget alert goes to Mariya only. No automatic key disabling or rotation (Mariya, 2026-12-04, O3); the risk is low because the guard reserves per token.

## Consequences

- Race-free without advisory locks or Redis; the guard lives in Phase 2's schema so Phases 3 and 4 call one existing function.
- Estimated owner use is about $32-39/month depending on the live provider, which can pass the $34 default. That is accepted: Mariya raises her budget; measure real `UsageEvent` costs in the first week.
- The live settle is an estimate for token-priced models until the Phase 5 reconciliation.
- Monthly reconciliation with provider usage APIs (including OpenAI's usage API for live calls): Phase 5, optional.

## Sources

- Review sections 2.7 and 5; Review A (`docs/reviews/2026-12-04-review-a-spec-decisions.md`) R2, R5, R6, R8, R9, R10, R15
- https://vercel.com/docs/workflows/pricing (cron and job limits on Hobby)
