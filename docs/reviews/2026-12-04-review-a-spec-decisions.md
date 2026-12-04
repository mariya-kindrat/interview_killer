# Review A: spec v4, decisions 0001-0010, roadmap (2026-12-04)

Status: complete
Reviewer: independent reviewer (Claude Opus 5.5), scope A of 2. The Phase 1 plan is scope B, reviewed separately.
Material: `CLAUDE.md`, `docs/reviews/2026-12-03-architecture-phase-1.md`, spec `2026-12-03-interview-killer-design.md` (v4), roadmap, `docs/decisions/0001`-`0010`.
Owner input: Mariya approved all review recommendations D1-D7, and added: "remember the app only for me even though it should be prod ready as it goes to portfolio, so costs are ok."

## Verdict

**Approve with fixes.** All 3 critical and all 12 important review findings are handled in the spec, decisions and roadmap, and D1-D7 are recorded faithfully. Before Phase 2 or 4 planning, fix the four items below. None of them blocks Phase 1 Tasks 1-2 or the spike:

1. Owner recording storage breaks the Vercel Hobby Blob limits (R1).
2. The cap wording contradicts itself (R2).
3. The end-of-mock data flow is missing (R3).
4. Calls should close through the documented REST hangup, not "via sideband" (R4).

## 1. Architecture findings: how each one was resolved

| Review # | Resolved in | Verdict |
|---|---|---|
| C1 cost | 0002, 0004, 0006 (cached question audio), spec 11 | Resolved. See R2 for the cap wording |
| C2 live limits | 0009, spec 7/9/11, roadmap Phase 4 | Resolved in shape. The close mechanism needs a fix (R4) |
| C3 PCM capture | 0010, spec 7, CLAUDE.md architecture rules | Resolved. Repeat mode detail in R7 |
| I1 model names | 0003, CLAUDE.md, spec 7 | Resolved |
| I2 race-free guard | 0004, spec data model and 11, roadmap Phase 2 | Resolved. Small gaps in R6 and R9 |
| I3 post-call scoring | 0007 | Resolved |
| I4 interruptions | 0001, 0003, spec 2/7/8 | Resolved (not promised until the spike) |
| I5 TTS proxy | 0006, spec 7/11 | Resolved |
| I6 anonymous sign-ups | 0004, 0005 | Resolved. Repeats not counted in quotas (R8) |
| I7 limits UI | spec 7 `/api/limits`, spec 10 | Resolved in the spec. Phase 1 coverage is for scope B |
| I8 async report | 0007, spec data model and 9/10 | Resolved. The start trigger is unclear (R3) |
| I9 Azure no hard cap | 0004 | **Partly.** The review asked for a budget alert *with an action that disables or rotates the key*. 0004 says "no automatic key disabling in v1". The owner approved the review's version (R10) |
| I10 schema | spec data model, 0010 | Resolved |
| I11 Claude API rules | 0002, spec 7 | Resolved as written. Not re-verified in this review (see Sources) |
| I12 recordings privacy | 0007, spec 9/10/11 | Resolved |
| M1-M11 | spec data model, 5, 12, 16; CLAUDE.md | Resolved or handed to the Phase 1 plan (scope B) |

## 2. Findings ranked

### Important

**R1. Owner recordings will exceed the Vercel Hobby Blob limits, and the lockout breaks cached question audio too.**
- Where: 0010 (Capture, "local WAV buffer (for retry and, for Mariya only, storage)"); 0007 (Recordings); spec data model (`Attempt.recording pathname`) and 11 (Recordings, "kept 30 days").
- Evidence (Vercel Blob pricing):
  - Hobby includes 1 GB of storage and only the "First 2,000" advanced operations (uploads) a month.
  - When a Hobby limit is exceeded, "you will not be able to access Vercel Blob ... you will have to wait until 30 days have passed".
- Arithmetic:
  - WAV at 16 kHz, 16-bit mono is 1.92 MB per minute.
  - Drills at her stated use (about 460 minutes of her speech a month): about 880 MB.
  - Mock calls (8 x 30 minutes): about 460 MB.
  - With 30-day retention that is about 1.3 GB held at any time.
  - Uploads: 300 answers plus about 900 repeats, plus cached question audio (questions x voices), passes 2,000 in the first month.
- Fix:
  - (a) Do not store drill or repeat audio by default. Keep the local WAV only for retry.
  - (b) Store only her mock recording, compressed (MediaRecorder `audio/webm;codecs=opus` on the same `MediaStream`, about 0.5 MB/min).
  - (c) Set retention with Blob TTL (`setTtl`, free deletion) instead of a cleanup cron.
  - (d) Cache question audio lazily, on first play, not for the whole bank.
  - (e) Add a Blob usage check to the Phase 5 checklist.
- Owner decision: see O2.

**R2. The cap wording contradicts itself.**
- Where:
  - Spec 2 says "kept under a $40/month total spend cap". Spec 4 lists "Spend above the cap" as an anti-goal.
  - Spec 11 says "per the cost stance, Mariya raises her cap rather than lowering quality". 0004 Consequences says the same.
  - The spec's own estimate ($32-39 for her) can pass her $34 budget. Raising it breaks the $40 total.
- Her quote says "costs are ok". It does not say whether $40 is still a hard ceiling.
- Fix: decide (O1). Then write one sentence in spec 2, spec 11 and 0004. For example: "$40 is the default; the owner budget is a config value Mariya may raise; the visitor pool stays $5."

**R3. The end-of-mock data flow is not specified.**
- Where: spec 7 (`/api/realtime/calls/[id]/end` "starts the report job"; Workflow "close ..., settle cost"); 0007 ("When the call ends, the browser sends its utterance scores"); 0009.
- Gaps:
  1. The server holds no transcript. The sideband is not kept open, and cannot be: a single function or Workflow step stops at 300 s. So the interviewer captions and her Azure utterances exist only in the browser.
  2. No endpoint receives them, and nothing orders the upload before the report job.
  3. On time-up, the Workflow closes the call but does not start the report.
  4. If the tab is closed, no scores arrive, and nothing says what happens then.
  5. The data model does not say how Azure utterances (with offsets) map onto mock `Turn`/`Attempt` rows.
- Fix:
  - Add `POST /api/mock/[id]/transcript`: interviewer caption items plus utterance scores, Zod-validated, ownership-checked, idempotent.
  - Start the report job when that upload arrives, not on `/end`.
  - The deadline Workflow, after hangup, waits a short grace for the upload. If none arrives, it marks `MockReport.status = failed` with reason `no-transcript`.
  - Note that the transcript is client-reported. That is acceptable, because the report only affects the caller.
  - The mapping can be defined in the Phase 4 plan, but name the endpoint now in spec 7 and 0007.

**R4. Close calls with the documented REST hangup, not "via sideband".**
- Where: 0009 (Decision, third bullet), spec 7 (Workflows), roadmap spike item (2), 0008 item 2.
- Evidence:
  - OpenAI's API reference has "Hang up call", `POST /v1/realtime/calls/{call_id}/hangup`, which ends an active call "whether it was initiated over SIP or WebRTC".
  - The server-controls guide documents only `session.close` on a sideband, and only for GPT-Live. It does not say that closing a sideband ends a WebRTC call.
  - Third-party reports: a repeated hangup returns 404 `call_id_not_found`.
- Fix:
  - The deadline step and `/end` call hangup with the API key.
  - Treat a 404 as "already ended". The deadline Workflow can then run safely after a user-ended call.
  - The sideband is no longer needed for v1. That is one moving part less.
  - Change spike item (2) to "verify hangup ends the WebRTC call; for GPT-Live, verify its close mechanism".
  - Confirm in the spike where the `call_id` comes from in the create response (one third-party guide says the `Location` header; unverified).

**R5. Settling realtime cost "from `response.done` usage" needs the sideband open for the whole call.**
- Where: 0004 (Estimates), review 2.7.
- With R3 and R4 the server does not watch the call, so this settle source does not exist.
- Fix: settle live calls from duration x a configured per-minute rate. This is exact for GPT-Live and an estimate for realtime-mini. Reconcile with OpenAI's usage API in Phase 5, as already planned. Change one line in 0004.

### Minor

**R6. `SpendLedger` row creation is undefined.** The conditional `UPDATE ... RETURNING` refuses whenever the month's row is missing. Fix: `INSERT ... ON CONFLICT DO NOTHING` for (month, budget) before the update, in the same transaction. Add one line in 0004.

**R7. Repeats must use single-shot recognition.**
- Microsoft: "In continuous mode, the `EnableMiscue` option is not supported."
- The repeat pass rule (spec 14) depends on `omission`/`insertion`, which need miscue.
- 0010's "(short, completeness and miscues available)" is only true for single-shot `recognizeOnceAsync` (under 30 s).
- Fix: say so in 0010 (Modes) and spec 7 (SpeechScorer).

**R8. Visitor quota counts drill answers, not Azure tokens.**
- Every repeat needs scoring. Each token reserves 10 minutes (0004), about $0.22 at $1.30/h.
- Fix: define the visitor quota as Azure tokens per day (for example 6), or let one 10-minute token cover an answer plus its repeats. Update 0005.

**R9. Stale reservations are released by the daily cron only.** On Hobby the cron runs at an imprecise time. This is acceptable. Note that up to a day of reserved visitor pool can be blocked.

**R10. Azure key auto-disable was dropped without the owner's sign-off** (0004, last bullet). The review recommended it and Mariya approved the review. Either:
- add an Azure budget alert with an action group that regenerates the key, or
- record her explicit OK to drop it (O3).

The risk is low because the guard reserves per token.

**R11. Status labels.**
- 0009 and 0010 say "Accepted (2026-12-04, Mariya)", while spec 14 lists them under "Calls made by the designer (to check)".
- Spec 5 says "approved v4", but no record shows that Mariya approved the v4 text itself (she approved the recommendations).
- Fix: move 0009/0010 to spec 13, or mark them "Accepted via review approval". Add "approved by Mariya on <date>" to the spec header once she has read v4.

**R12. Naming and number drift.**
- CLAUDE.md (Architecture rules) says "Server code uses provider interfaces (`SpeechScorer`, ...)". `SpeechScorer` runs in the browser (spec 7, 0007). Say "client and server provider interfaces".
- CLAUDE.md names Recharts; spec 15 leaves the chart library to the builder.
- Spec 15 leaves "visitor limit numbers" to the builder; 0005 and spec 11 fix them (3 answers, one 3-minute mock).
- Fix: align each pair in one place.

**R13. Azure tier not stated.** F0 allows 1 concurrent request. Add "S0" to spec 5 or 0007.

**R14. GPT-Live in 0009 ("the same shape uses ... `POST /v1/live/sessions`") is unverified.** It may not use an SDP exchange at all. This is already a spike item. Keep it, but word 0009 as "if GPT-Live is picked, 0009 is revised from spike results".

**R15. Reservation for live calls should include the grace period** (`limit + grace`). Add a word in 0004 and 0009.

## 3. Technical checks (claims in scope)

| Claim | Result |
|---|---|
| Azure JS SDK takes raw PCM, not compressed audio; continuous streaming assessment "can be unlimited through the Speech SDK"; prosody en-US only; unscripted has no completeness | Consistent with Microsoft Learn (updated 2026-11-30). JS streaming sample uses a push stream (`AudioInputStream.createPushStream`). Browser use with an AudioWorklet push stream is plausible; the spike verifies it. Repeat mode: see R7 |
| Server-side call creation (`POST /v1/realtime/calls`) | Documented (review sources). Close: use REST hangup (R4) |
| Vercel Hobby: functions 300 s default and max; 4.5 MB request body | Confirmed (Vercel functions limits, updated 2026-08-24) |
| Vercel Blob Hobby: 1 GB | Confirmed, plus 2,000 uploads/month and a 30-day lockout when exceeded (R1) |
| Prisma 7 pin | Confirmed: `npm view prisma dist-tags` gives `latest: 8.0.0-rc.39`, `prev: 7.10.1`. `@prisma/adapter-neon` latest is 7.10.1. Pinning every package to `@7` is correct |
| Vercel Workflows on Hobby, Claude `output_config.format` / `fallbacks` / forced `tool_choice` 400 | Not re-checked here (lookup budget). Taken from the architecture review's sources. Verify in the spike (item 5) and the Phase 2 plan |

## 4. Overengineering for one main user

The core (one shared scorer, reserve-then-settle, server-owned calls) is fine and small. Candidates to defer, at no cost to the "production ready" portfolio story:

- **YAML re-import with stable-key matching** (spec 7, Question bank, item 3). The in-app editor is the source of truth. Keep the one-time import and export only, and add re-import if she actually needs bulk edits.
- **Data export for all users** (spec 16). Keep delete (the Clerk webhook). Visitors have almost no data. Export can be her YAML export.
- **Sideband** (0009). Not needed with hangup (R4).
- **Drill recording storage** (R1). Scores and transcript carry the value. Audio replay of her mock is enough.
- **Neon branch per preview** (spec 12/16). Keep it, but it can wait until previews actually touch the database (Phase 2).
- **Monthly reconciliation** is already optional. Upstash is already Phase 5. Good.

## 5. Owner decisions needed (Mariya)

- **O1. Is $40/month a hard ceiling, or may your own budget rise above $34?** The docs currently say both (R2).
- **O2. Recordings.**
  - (a) Keep only your mock call recordings (compressed). Drill answers keep transcript and scores, no audio (recommended; fits the free Blob tier).
  - (b) Keep drill audio too: needs Vercel Pro ($20) or another store.
  - Separately: is 30 days the right retention for your own recordings, or longer?
- **O3. Azure key auto-disable on a budget alert:** build it (as the review recommended), or accept alert-only (current 0004)?
- **O4. Visitor repeats:** count them in the daily quota (as tokens), or let one token cover an answer and its repeats?
- **O5. Spike funding:** the spike spends under $5, but OpenAI and Anthropic prepaid credits must be bought first (minimum purchases apply), and Azure needs an S0 resource. Confirm you will set these up before the spike.

## 6. Sources

- OpenAI, Hang up call: https://developers.openai.com/api/reference/resources/realtime/subresources/calls/methods/hangup
- OpenAI, Telephony and SIP (200 OK on teardown): https://developers.openai.com/api/docs/guides/voice-sip
- OpenAI, server-side controls (sideband `session.close`, GPT-Live): https://developers.openai.com/api/docs/guides/voice-server-controls
- pydantic-ai PR (hangup on WebRTC, 404 on repeat): https://github.com/pydantic/pydantic-ai/pull/11075
- Microsoft Learn, pronunciation assessment (streaming unlimited, continuous mode no miscue, prosody en-US, unscripted): https://learn.microsoft.com/en-us/azure/ai-services/speech-service/how-to-pronunciation-assessment
- Vercel Functions limits: https://vercel.com/docs/functions/limitations
- Vercel Blob pricing and Hobby limits: https://vercel.com/docs/vercel-blob/usage-and-pricing
- npm registry: `npm view prisma dist-tags`, `npm view @prisma/adapter-neon dist-tags` (run 2026-12-04)
