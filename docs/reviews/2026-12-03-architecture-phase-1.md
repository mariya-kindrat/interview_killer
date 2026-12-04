# Architecture Review (Gate 1): before Phase 1

Date: 2026-12-03 (research done 2026-12-03/04)
Reviewer: independent architecture reviewer (Claude Opus 5.5), with web research on current provider docs
Material reviewed: `CLAUDE.md`, spec `2026-12-03-interview-killer-design.md` (v3), roadmap, Phase 1 plan
Status: for Mariya's decision. The spec, plans and CLAUDE.md were not edited.

## 1. Summary verdict

**Approve the direction, with changes before Phase 1 Task 3.** Approach C, Azure pronunciation scoring, the Next.js/Clerk/Neon/Prisma/Vercel stack and the "UI talks only to client interfaces" rule are sound. Three problems must be fixed first, because they either break a hard constraint or would force a rewrite of Phase 1 work:

1. **The $40 cap is not met by the spec's own choices.** With Opus 5.5 on every drill turn and Mariya's stated usage, the estimate is about $40-45/month *before any visitor*. Per-route model choice, cached question audio and a separate visitor budget bring it to about $25-32.
2. **The live mock cannot be limited the way the spec says.** A browser timer plus a short-lived client secret does not enforce a visitor's 3-minute limit or the spend cap. OpenAI's client secret can open several sessions until it expires, and a session can then run up to 60 minutes. The server needs to own the call (OpenAI's "unified interface") and close it at a deadline.
3. **The Phase 1 audio interface does not fit Phase 3.** `submitAnswer({ audio: Blob })` with a MediaRecorder `webm/opus` recorder cannot feed the Azure browser SDK. The SDK accepts only raw PCM ("The Speech SDK for JavaScript does not support compressed audio"), and with in-browser scoring the score is computed *while* she speaks, not after a Blob is uploaded.

A short **provider spike** (about one day, a few dollars, local only) should come before Task 3 to confirm the assumptions that the interfaces depend on (section 5, D7).

Model names also need updating: `gpt-realtime-mini` shuts down on 2027-01-20, before Phase 4 is likely to ship. Use `gpt-realtime-2.1-mini` (or GPT-Live, see D2).

## 2. Decision-by-decision evaluation

### 2.1 Approach C (scored drills plus live mock): **keep, with one refinement**

- The split is right. Measured per-word scores need a turn-based pipeline. A real-interview feel needs a speech-to-speech model. Neither does both well.
- Refinement: run **the same Azure scorer in the browser during the mock call**, on her microphone track, in continuous unscripted mode (see 2.2). Both modes then share one `SpeechScorer`. Post-call work shrinks to one Claude report call, and there is no need to upload and decode a 45-minute recording just to score it.
- Unverified spec claim: "the interviewer ... interrupts". Half-duplex realtime models (gpt-realtime-2.1 family) respond when the user stops; the user can barge in, but the model does not naturally cut *her* off. A "tough interviewer interrupts rambling" behavior needs app logic (a timer that triggers a response) or a full-duplex model (GPT-Live "can listen while speaking"). Confirm in the spike before promising it in the UI.

### 2.2 Azure AI Speech Pronunciation Assessment: **keep Azure; change how audio is captured and how the mock is scored**

Evidence (Microsoft Learn, updated 2026-11-30):
- Scripted mode (reference text, for the repeat loop) returns accuracy, fluency, completeness, prosody and miscues. Unscripted mode (no reference text, for free answers) returns accuracy, fluency, prosody and, in en-US, content scores (vocabulary, grammar, topic). **Unscripted mode has no completeness score**.
- "Prosody assessment is only available in the en-US locale" (SDK 1.35+). Phoneme- and syllable-level detail and IPA/SAPI phoneme names are en-US.
- "If your audio file exceeds 30 seconds, use continuous mode ... In continuous mode, the EnableMiscue option is not supported." Streaming mode: "The recording time can be unlimited through the Speech SDK."
- For unscripted mode, "the STT model used is different from Azure STT"; Microsoft suggests STT first and then a scripted assessment when highly accurate text is needed. That doubles the cost. Accept unscripted for drills and revisit only if transcripts are poor.
- **JavaScript SDK: compressed audio is not supported.** It accepts 16 kHz, 16-bit mono PCM.
- Browser auth: the server calls `issueToken` and gets a token that is "valid for 10 minutes"; the browser uses `SpeechConfig.fromAuthorizationToken()`. Long sessions must refresh the token.
- Cost: the official price page shows placeholders. Secondary sources (Microsoft Q&A, reviews) give about $1.00/hour for real-time STT plus about $0.30/hour for the add-on that includes prosody, so **about $1.30 per audio hour**. Fast transcription ($0.36/h) does **not** support pronunciation assessment. The free F0 tier has 5 hours/month but **1 concurrent request**, which is not usable for a public app.

Post-call scoring of a 10-45 minute recording, options compared:

| Option | Works? | Notes |
|---|---|---|
| Fast or batch transcription | No | No pronunciation assessment on those endpoints |
| Real-time SDK on the server over the whole file | Poorly | Vercel Hobby functions stop at 300 s; the Node SDK also needs PCM (GStreamer is not available on Vercel), so opus must be decoded first (ffmpeg binary); about real-time speed |
| Chunk by her turns, one Workflow step per chunk | Yes | Needs per-turn clips (PCM/WAV or decode), timestamps from realtime events and a durable job; the most moving parts |
| **Live parallel stream in the browser (recommended)** | Yes | Same scorer as drills, results per utterance with offsets, no upload or decode, no long job. Costs the whole call duration (about $1.30/h), not just her speaking time. Needs token refresh every 9 minutes and echo cancellation (or headphones) |

Alternatives checked: Speechace (unscripted "Score Speech" only on the premium tier, responses up to 2 minutes, plans from about $40/month), SpeechSuper (per request, $20/month minimum), ELSA (enterprise quote only). None beats Azure on price, en-US prosody and browser streaming together. **Keep Azure.**

### 2.3 Azure neural TTS with speaking styles: **keep Azure TTS; change the temperament approach**

- Styles exist only on some en-US voices, mostly older ones: Jenny, Guy, Aria, Davis, Jane, Jason, Sara, Tony, Nancy (friendly, unfriendly, cheerful, ...), Ava (angry, fearful, sad only), and a few multilingual voices with "empathetic/serious". The newer, more natural DragonHD voices list **no explicit styles**; they adapt tone automatically.
- "unfriendly" on an older voice will sound cartoonish for a "tough" interviewer. Temperament should come mainly from **wording (Claude) plus SSML prosody (rate, pauses)**, with styles as an optional extra on voices that have them. Pick voices for realism (HD), not for style support.
- Cost is small either way: neural about $15 and HD about $22 per 1M characters (Microsoft price change to $22 for HD, March 2026). At about 150k characters/month this is $2-4.
- **Cache the question audio.** Questions are static: synthesize once per question, voice and version, and store it in Blob. That saves cost and removes TTS latency at the start of every turn.
- Alternatives: OpenAI `gpt-4o-mini-tts` and `tts-1` **shut down on 2027-01-06**; OpenAI names `gpt-realtime-2.1-mini` as the replacement. It would give the same voice in drill and mock (marin/cedar) with tone instructions, but needs a realtime session per utterance, which is more complex. ElevenLabs Flash is about $40/1M characters (about $5/month here), the most realistic, but adds another vendor and key. Owner decision D5, low stakes.

### 2.4 OpenAI realtime over WebRTC: **keep WebRTC; change auth to the server-side "unified interface", update model names, add server-side enforcement**

Evidence:
- Current models: `gpt-realtime-2.1-mini`: text $0.60/$2.40, **audio $10 input / $0.30 cached / $20 output per 1M tokens**, 128k context, WebRTC/WebSocket/SIP. `gpt-realtime-2.1` is about 3.2x the price ($32/$64 audio). `gpt-realtime-mini` and `gpt-realtime` **shut down 2027-01-20**.
- "The maximum duration of a Realtime session is 60 minutes." A 45-minute mock fits.
- Client secrets: `expires_after` 10-7200 s; the expiry "only limits when it can be used to create sessions"; "A secret can be used to create multiple sessions until it expires."
- **Unified interface:** "The browser makes a request to a developer-controlled server using the SDP data ... The server combines that SDP with its session configuration ... authenticating it with its standard API key" (`POST /v1/realtime/calls`). No secret reaches the browser, and the server learns the `call_id`.
- Sideband: the server can attach with `wss://api.openai.com/v1/realtime?call_id=...` to watch events, update instructions or close the session. A community thread (Sep 2026) reports `call_id_not_found` on the sideband for calls created with *ephemeral keys*. That is another reason to use the unified interface.
- Interruptions: VAD (`semantic_vad`) cancels the model when she speaks; WebRTC truncates unplayed audio automatically.

Recommended flow: the browser posts its SDP to `/api/realtime/session`. The server checks auth, quota and spend; *reserves* the maximum cost for the allowed minutes; posts SDP plus session config (persona, plan, voice) with its API key; stores `call_id`; returns the answer SDP; and starts a **deadline workflow**: `sleep(limit + grace)`, then attach to the sideband and send close. Workflow sleeps use no compute. This enforces the visitor limit and the cap without a 45-minute function. Confirm in the spike that closing from the sideband ends a WebRTC call.

Transcripts: interviewer text from `response.output_audio_transcript.*` events (included). Her text: from the Azure parallel stream (2.2), so OpenAI's own input transcription is optional.

Recording her microphone track in parallel: MediaRecorder on the same `MediaStream` works. A 45-minute opus file is about 10-20 MB, over Vercel's 4.5 MB request body limit, so upload it **directly to Blob with a presigned PUT** (`handleUploadPresigned`). With the Azure live stream, this recording is needed only for replay; make it optional (D6).

Alternatives:

| | gpt-realtime-2.1-mini | GPT-Live-1.1 (OpenAI, Nov 2026) | Gemini Live (gemini-4-live / 3.8-live) |
|---|---|---|---|
| Price | token-based; my estimate about $1.5-2.5/h for a 2-person interview (context is re-billed every turn, mostly cached) | **$0.05/min active ($3/h), $0.02/min standby**, flat and predictable | $3/$12 per 1M audio tokens (about $0.005/$0.018 per minute); free tier **uses content to improve Google products**, so it is not acceptable for her private content |
| Duplex | half-duplex, barge-in | **full duplex**, "can listen while speaking" | half-duplex with VAD |
| Session | 60 min | not documented on the pages read | 15 min audio-only without context compression; about 10 min per connection; needs resumption |
| Control | full turn and instruction control, sideband | server creates the session (`POST /v1/live/sessions`, API key only); short prompt; detailed rules are meant for a "delegation" backend | session config, tools |
| Fit | mature, cheapest per minute | most human-like, simplest cost guard (minutes x rate) | cheapest paid, but 15-min cap adds complexity |

Pick: decide after a 30-minute listening spike (D2). Keep `LiveTransport` provider-neutral and replace `model: "mini" | "full"` with a neutral tier.

### 2.5 Claude Opus 5.5 for feedback: **needs decision (D1); my pick is per-route models**

- Prices per 1M tokens: Opus 5.5 $4/$20, Sonnet 5.5 $2/$10, Haiku 5.5 $0.10/$0.50 (Anthropic model table, cached 2026-11-03).
- Per drill turn (about 3k input, about 1.5k output including thinking): Opus about $0.042, Sonnet about $0.021, Haiku about $0.001. For 300 turns/month: **$12.60 / $6.30 / $0.30**.
- Opus 5.5 specifics to plan for: thinking cannot be disabled; effort defaults to `medium`, so set it explicitly (`low` is enough for drill feedback). **Forced `tool_choice` returns 400**, so use structured outputs (`output_config.format`, `messages.parse` with a Zod helper), not a forced tool. Enable server-side refusal fallbacks (`fallbacks: "default"`). Keep the Zod feedback schema simple: structured outputs support a JSON Schema subset, and the SDK helper validates the rest client-side.
- Drill feedback is short, frequent and latency-sensitive. Mock reports are long, rare and quality-sensitive. Use different models per route, behind `FeedbackModel`, chosen in config. Build a 20-answer eval set from the demo questions to compare models before committing (Phase 3).
- Repeat attempts must **not** call Claude: `isRepeatPassed` uses Azure scores only. Make that explicit in the Phase 3 plan.

### 2.6 Platform

| Item | Verdict | Evidence and notes |
|---|---|---|
| Next.js 16 on Vercel | Keep, **stay on Hobby** | Hobby is $0 for personal non-commercial use, which fits a portfolio. Pro ($20) would take half the budget. Hobby limits: function **max 300 s**, 4.5 MB request body, 1 GB Blob, daily cron only. The design must respect all of these (presigned uploads, short functions, workflows for anything long). In Next 16, middleware is `proxy.ts`; follow Clerk's current Next 16 setup. |
| Clerk | Keep | Hobby: 50,000 monthly retained users, "Captcha challenges, device checks", brute-force protection, waitlist mode, custom domain. Blocklist and disposable-email blocking are not on Hobby. Use waitlist mode as an emergency switch if abuse starts. |
| Neon + Prisma 7 | Keep | Free plan: 100 CU-hours per project per month, 1 GB storage. Neon docs: use `@prisma/adapter-neon` (`new PrismaNeon({ connectionString })`), and **pin every Prisma package to @7, because `prisma@latest` now points to a Prisma 8 prerelease**. Needs Node 22+ (global WebSocket). Expect a cold start after scale-to-zero; acceptable. Use Neon branches for preview deployments, or previews will share the production database. |
| Vercel Blob private | Keep | **Private Blob is GA** with signed URLs: `issueSignedToken` (server, max 7 days, default 1 h) plus `presignUrl` (GET/HEAD/PUT/DELETE, per pathname); browser uploads with `handleUploadPresigned` / `uploadPresigned`. "You must authenticate and authorize the user inside" `getSignedToken`. Store **pathnames**, not URLs, in the database. |
| Background jobs | **Vercel Workflows** (no Inngest) | GA, available on Hobby (50,000 events and 1 GB written per month included; data retention not on Hobby). Steps run as functions (300 s each on Hobby), max payload 50 MB, unlimited `sleep`. Pass ids, not transcripts, so private text is not stored in run logs; start runs with auto-delete. Two uses: mock report (retries, status) and the realtime deadline enforcer. |
| Rate-limit store | Defer, then Upstash | Upstash free: 500k commands/month. The spend guard belongs in Postgres (transactional), not Redis. Add Upstash in Phase 5 only for per-IP request limits. |
| Sentry | Keep (free tier) | No change. |

### 2.7 Data model and spend guard: **keep the shape, change the guard to reserve-then-settle**

Data model findings:
- `Session` collides with auth vocabulary (Clerk sessions). Rename it `PracticeSession`.
- `Attempt` should reference `questionVersionId`, not only the question. Store the recording **pathname** (private Blob), not a URL. Add a client-generated `attemptId` (idempotency key) so Retry cannot create duplicates.
- `PronunciationScore`: `completeness` and `prosody` must be **nullable** (unscripted mode has no completeness). Azure error types include `UnexpectedBreak`, `MissingBreak` and `Monotone` besides the four in the plan. Keep phonemes and syllables in the word JSON (JSONB).
- `Feedback` for "attempt or session report" is polymorphic. Use a separate `MockReport` table with `status` (`processing | ready | failed`), which the UI polls.
- Missing tables: `UserSettings` (voice, temperament, answer limit), `SpendLedger` (one row per month, see below), and retention fields (`deleteAfter`) on recordings.
- Missing rule: owner identity. Use a Clerk metadata role or an `OWNER_CLERK_USER_ID` env var, checked server-side.
- Parts and topics with archived questions that have history: define archive-or-block for them too, not only for questions.

Spend guard:
- "Record an estimated cost after each call, stop when the month-to-date sum reaches the cap" has a **race**: N concurrent requests all read $39 and all pass. Long calls also spend after the check.
- **Reserve then settle.** Before issuing any token or session, reserve the worst-case cost with one atomic statement:
  `UPDATE "SpendLedger" SET reserved = reserved + $x WHERE month = $m AND reserved + spent + $x <= cap RETURNING ...`.
  No row returned means refuse. After the call, settle (`spent += actual`, `reserved -= x`) and write a `UsageEvent` (`provider`, `units`, `estimatedCost`, `actualCost`, `reservationId`, `status`, `providerRequestId`). Release stale reservations with the daily cron. This is race-free without advisory locks; an advisory lock (as in Bolzano's `hold.ts`) also works.
- How accurate each estimate can be:
  - Claude: exact (response `usage`).
  - TTS: exact (characters).
  - Azure token: the server cannot see actual usage. A 10-minute token allows up to 10 minutes of any Speech operation, so **reserve 10 minutes per token** for visitors, settle to the client-reported duration capped at 10 minutes, and limit tokens per user per day.
  - Realtime: reserve `limit x max rate`; settle from duration (GPT-Live) or sideband `response.done` usage (realtime).
- Enforcement points: `/api/speech/token`, `/api/tts`, `/api/turns` (before Claude), `/api/realtime/session`, report job start. That is every place money is spent, and nowhere else.
- **Two budgets**: owner (for example $34) and a **visitor pool** (for example $5/month, plus a per-visitor daily cap). Per-user quotas alone fail, because anyone can create many Clerk accounts.
- Provider backstops: Anthropic and OpenAI use **prepaid credits; turn auto-recharge off**. That is the real hard stop. Azure is postpaid, and Azure budgets **alert** rather than stop; add a budget alert with an action that disables or rotates the key. The spec's "hard limits in each provider dashboard" is not available on Azure.
- Monthly reconciliation of estimates against provider usage and cost APIs: Phase 5, nice-to-have.

### 2.8 Security and privacy

| Risk | Finding | Recommendation |
|---|---|---|
| Realtime secret in the browser | A secret can create several sessions; the session outlives the secret | Unified interface: no secret in the browser at all |
| Azure token in the browser | Region-scoped, 10 minutes, usable for any Speech call (including TTS) | Issue per answer; daily cap per user; reserve the cost; never for signed-out users |
| `/api/tts` as a free TTS proxy | `PracticeClient.speak(text)` takes arbitrary text | The API takes typed references only: question id, attempt id (feedback summary or repeat target), sample voice id. The server builds the text. |
| Ownership | Spec is correct (checks in every data function). The mock config sends `setId`/`partIds` from the client. | The server rebuilds the question plan from sets the user owns or the public set. Never trust a plan sent by the client. |
| Anonymous sign-ups | Unlimited accounts | Visitor pool cap, Clerk captcha, per-IP limit (Phase 5), waitlist switch. **Visitors cannot create question sets in v1** (D4). That removes storage abuse and injection surface. |
| Prompt injection into Claude | Question text, reference answer and her transcript are untrusted. Blast radius is small: no tools, scores come from Azure and not Claude, structured output fixes the shape. | Put untrusted text in delimited user content, never in the system prompt; the system prompt says it is data; validate output with Zod; never let Claude output reach another user. |
| Private content leakage | Her set is sent to OpenAI and Anthropic (both API, not used for training by default). Gemini's free tier would use it for training. | Do not use any provider's free tier that trains on data. Pass ids, not text, into Workflow runs. |
| Recordings | Voice is personal data; the repo is public | Private Blob, `userId/` path prefix, short signed GET URLs (5 min) after an ownership check. **Do not store visitor recordings** (or delete after 7 days). Add a short privacy notice and consent before the first recording. |
| Data deletion | Spec lists it (16) | Clerk `user.deleted` webhook: delete rows (cascade), Blob objects by prefix, and Workflow run data. Test it in Phase 5. |

### 2.9 Scale section (spec 16)

Correct and useful: stateless servers, pooled connections, cursor pagination, indexes, ownership checks in data functions, Zod at boundaries, background jobs, timeouts and retries.

Wrong or missing:
- Background job runtime: Hobby's 300 s step limit must be stated, and the 45-minute recording job as written would not fit (see 2.2).
- "Hard limits in each provider dashboard" is not true for Azure (2.7).
- Missing: reserve-then-settle (2.7), visitor pool, a privacy notice and consent, preview-database isolation (Neon branches), the Prisma `@7` pin, Node 22.
- Missing: server-authoritative time limits for live calls.

Overengineered for now (design for it, build later): feature flags (env config is enough), Redis before there is traffic, "millions of users" claims in the README (say "designed to scale out"). Idempotency keys: keep, only for attempt writes.

### 2.10 Phase order and the Phase 1 plan

Interface mismatches (most important first):

1. **Answer capture vs Azure browser scoring** (critical). `useRecorder` (MediaRecorder `webm/opus`) and `submitAnswer({ audio: Blob })` assume score-after-upload. The real flow streams PCM to Azure during capture, then sends transcript and scores (not audio) to `/api/turns`. Proposed shape, mocked in Phase 1:
   - `AudioCapture`: one `getUserMedia` stream feeds an AudioWorklet that produces 16 kHz Int16 PCM, used for (a) the level meter, (b) a scorer sink and (c) a local WAV buffer for retry and storage.
   - `PracticeClient.beginAnswer({ questionId, persona }) -> AnswerSession { stop(): Promise<AnswerResult>; cancel(): void }`, or two calls: `scoreSpeech(capture, mode)` and `submitTurn({ questionId, questionVersion, attemptId, transcript, score })`.
   - Drill state: `scoring` holds `{ attemptId, stage: "scoring" | "feedback" }`. Retry re-runs **only the failed stage**: Claude failed means resubmit the stored transcript and scores; Azure failed means rescore from the local WAV. That keeps Review Focus 3 ("no lost answer") without paying twice.
2. **`speak(text, persona)`** should take typed speech requests (`{ kind: "question", questionId } | { kind: "feedback", attemptId } | { kind: "repeat-target", attemptId } | { kind: "sample", voiceId }`) and return playable audio. The mock can still use `speechSynthesis`. Add a speak-failed event to the drill machine (show the text, move to `ready`).
3. **Mock call.** `end(): Promise<string>` resolving a report id hides that the report is asynchronous: `MockReport` needs `status`, and the report page polls. Handlers also need:
   - caption events with item ids and delta/final (not a plain string),
   - `onError`, `onUserSpeaking(bool)`,
   - a **server deadline** (`endsAt`) that drives the timer, with the server ending the call (`onStatus("ended", reason)`),
   - microphone permission errors and remote audio playback.
   Replace `model: "mini" | "full"` with a provider-neutral tier.
4. **Limits are missing from Phase 1.** The spec's e2e list includes "limits reached", but no task covers it. Add `PracticeClient.getLimits()` (drills left today, allowed mock minutes and tiers, `blocked: "quota" | "spend-cap" | null`) and UI states for each, with tests. The mock setup should show only the minute options the server allows (visitors: 3 minutes, not 10/20/30/45).
5. **Progress data.** `QuestionTree` takes `progress: Record<string, number>` but no client method provides it. Add `getQuestionStats(setId)`, `listAttempts(questionId, cursor)` (needed for Review Focus 5, "history stays visible"), and pagination on `listReports` and `getProgress` (range or cursor).
6. **Settings.** Put `useSettings` behind an async `SettingsClient` (`get`/`save`) now. The localStorage implementation is the Phase 1 mock, and Phase 2 swaps in the database without touching components. Read settings in a client component to avoid hydration mismatch. `VOICES` should map to real provider voices per persona: `{ id, label, azureVoice, realtimeVoice }`, in server config.
7. **Schemas.** `PronunciationScoreSchema`: nullable `completeness` and `prosody`, the full Azure error enum, optional phonemes. `AnswerResultSchema`: add `questionVersion`. `MockReportSchema`: add `status`.
8. **Plan construction.** `buildMockPlan` is pure and reusable, but the *real* plan must be built on the server, because it contains private reference answers and goes into the live model's instructions. The UI uses the engine only to show the planned count. That is fine; note it in Task 10.

Task sizing and order:
- Add **Task 0: provider spike** (throwaway branch, local keys, about one day):
  - Azure browser streaming latency with PCM worklet input,
  - unified interface plus sideband close for realtime,
  - GPT-Live vs `gpt-realtime-2.1-mini` listening test for interruptions and persona,
  - TTS voice shortlist.
  Then update Tasks 3, 6 and 10 interfaces.
- Task 6 grows: an AudioWorklet PCM capture is harder to test in jsdom. Keep a pure `PcmSink` interface and test the worklet math as a pure function; e2e uses Chromium's fake microphone.
- Move the axe checks into each page task's e2e test (CLAUDE.md already requires axe on every page). Keep Task 14 for the keyboard-only and reduced-motion passes.
- Task 1: Next 16 `create-next-app` makes Turbopack the default, and the flags may have changed. Check `npx create-next-app@latest --help` and use the current flags.
- Roadmap: Phase 2 (data and auth) before Phase 3 (drill pipeline) is fine *after* the spike. Move "spend guard (`SpendLedger`, reserve and settle)" into Phase 2's schema, so Phase 3 and 4 call one existing guard.

## 3. Findings ranked by severity

| # | Severity | Finding | Recommendation |
|---|---|---|---|
| C1 | Critical | Spec choices at stated usage cost about $40-45/month before visitors; the $40 cap is a hard constraint | Per-route models (D1), cached question TTS, visitor pool (D3), Azure only on her speech in drills |
| C2 | Critical | Live mock limits and cap cannot be enforced with a client secret and a browser timer (secret opens many sessions; session up to 60 min) | Unified interface (server SDP exchange with API key), reserve the maximum cost, Workflow deadline that closes via sideband; verify in spike |
| C3 | Critical | Phase 1 `submitAnswer(Blob)` and MediaRecorder `webm/opus` do not fit Azure browser streaming (PCM only, scoring during capture) | Redefine capture and scoring interfaces and the drill states before Task 3/6 (2.10 item 1) |
| I1 | Important | `gpt-realtime-mini` and `gpt-realtime` shut down 2027-01-20; OpenAI TTS models 2027-01-06 | Use `gpt-realtime-2.1-mini` or GPT-Live-1.1; do not plan OpenAI TTS |
| I2 | Important | Spend guard as written has a race and depends on after-the-fact estimates | `SpendLedger` atomic conditional update; reserve then settle; 10-minute reservation per Azure token |
| I3 | Important | Post-call scoring of a 45-minute recording does not fit Hobby (300 s, no GStreamer, JS SDK PCM-only) | Live parallel Azure stream in the browser (D6) |
| I4 | Important | "Interviewer interrupts" is not native to half-duplex realtime models | Spike; app-triggered interruption or full-duplex GPT-Live (D2) |
| I5 | Important | `/api/tts` would accept arbitrary text (free TTS proxy) | Typed speech requests; the server builds the text |
| I6 | Important | Anonymous sign-ups make per-user quotas meaningless; visitor-created sets add abuse surface | Global visitor pool; visitors read-only in v1 (D4); captcha; waitlist switch |
| I7 | Important | No "limits reached" UI or `getLimits()` in Phase 1, although the spec's e2e list requires it | Add method, states and tests (Task 7/10) |
| I8 | Important | Mock report is asynchronous but the interface and schema have no status | `MockReport.status`, polling; `end()` resolves a session id |
| I9 | Important | Azure has no hard spend cap | Prepaid credits with auto-recharge off (OpenAI, Anthropic); Azure budget alert that disables the key |
| I10 | Important | Unscripted mode has no completeness; Azure error types include prosody errors | Schema changes (2.10 item 7) |
| I11 | Important | Opus 5.5 rejects forced `tool_choice`; thinking cannot be disabled; effort default `medium` | Structured outputs via `output_config.format`; explicit effort; refusal fallbacks |
| I12 | Important | Recordings of the public's voices without notice or retention rules | Privacy notice and consent; no visitor recording storage (or 7-day deletion) |
| M1 | Minor | `Session` name collides with auth sessions | `PracticeSession` |
| M2 | Minor | Progress tree data, attempt history and pagination missing from clients | `getQuestionStats`, `listAttempts`, cursors |
| M3 | Minor | Settings hook bound to localStorage | Async `SettingsClient` |
| M4 | Minor | Speaking styles mostly on older voices; "unfriendly" sounds unnatural | Temperament through wording plus SSML; choose HD voices for realism |
| M5 | Minor | `prisma@latest` points to Prisma 8 prerelease | Pin `@7`; Node 22+ |
| M6 | Minor | Preview deployments would share the production database | Neon branch per preview |
| M7 | Minor | Store Blob URLs | Store pathnames; sign on read |
| M8 | Minor | axe checks only at the end (Task 14) | Add axe to each page task |
| M9 | Minor | Workflow run logs may persist private text | Pass ids only; auto-delete runs |
| M10 | Minor | Feature flags and Redis now are premature | Defer to when needed |
| M11 | Minor | `create-next-app` flags may be outdated in Next 16 | Check `--help` in Task 1 |

## 4. Decisions that need Mariya

**D1. Feedback model per route.**
- Options:
  - (a) Opus 5.5 everywhere: best quality, about $12.60/month for drills, breaks the cap with visitors.
  - (b) Sonnet 5.5 for drill turns and Opus 5.5 for mock reports: about $6.30 + $1.80.
  - (c) Haiku 5.5 for drill turns and Opus 5.5 for reports: about $0.30 + $1.80; grammar nuance may be weaker.
- **My pick: (b), and test (c) with a 20-answer eval in Phase 3.** If Haiku matches on the eval, switch, which frees about $6 for more mock minutes.

**D2. Live voice provider.**
- Options:
  - (a) `gpt-realtime-2.1-mini`: cheapest, most control, half-duplex.
  - (b) GPT-Live-1.1: $3/h flat, full duplex, the most human-like, newer, with less turn control.
  - (c) Gemini Live: cheap, but a 15-minute session cap, and its free tier trains on data.
- **My pick: decide after the spike. Lean (b) if it follows the interview plan and persona well, since a real-interview feel is your top priority; otherwise (a).** Not (c).

**D3. Budget split.**
- Options: (a) one $40 cap (visitors can use up your practice money), (b) owner $34 plus visitor pool $5 plus $1 margin, (c) visitors get drills only, no live mock.
- **My pick: (b).** Visitors get 3 drills/day and one 3-minute mock per day while the pool lasts; then a friendly "demo budget used up this month" message.

**D4. Visitors' own question sets in v1.**
- Options: (a) allowed (as in the spec), (b) read-only demo set for visitors, editing only for you.
- **My pick: (b).** It removes storage abuse and injection surface, and editing stays fully demoable on your account. It can be opened later behind a per-user cap.

**D5. Drill interviewer voice.**
- Options: (a) Azure HD voices with wording and SSML for temperament, (b) Azure style voices (Jenny, Guy, Aria, Davis), (c) ElevenLabs, (d) OpenAI realtime-mini as TTS (same voice as the mock).
- **My pick: (a).** One speech vendor, natural voices, about $3/month. Revisit (d) if the voice change between drill and mock bothers you.

**D6. Mock pronunciation scoring.**
- Options: (a) live parallel Azure stream in the browser during the call, (b) record, upload, then a chunked background job after the call.
- **My pick: (a).** Simpler, no 300 s problem, scores ready when the call ends. It costs about $1.30 per call hour (whole duration).
- Then decide separately whether to keep the full call recording for replay. My pick: yes for you (presigned upload, 30-day retention), no for visitors.

**D7. Add a provider spike before Task 3.**
- Options: (a) spike first (about one day, under $5), (b) build Phase 1 as planned and adjust later.
- **My pick: (a).** Phase 1 interfaces depend on four unverified assumptions (Azure PCM streaming latency, sideband close, interruption behavior, voice quality).

## 5. Monthly cost estimate (updated)

Assumptions (Mariya): 20 drill hours with about 15 answers/hour at about 75 s, plus 3 repeats of about 5 s each, so about 23 minutes of her audio per hour and about 7.7 audio hours/month. 4 mock hours as 8 calls of 30 minutes. Claude per drill turn about 3k input and 1.5k output tokens; per report about 25k input and 6k output.

| Item | Unit price (source) | Mariya / month |
|---|---|---|
| Azure pronunciation, drills (7.7 h) | about $1.30/audio h (STT $1 + add-on; secondary sources) | $10.00 |
| Azure pronunciation, mock live stream (4 h) | same | $5.20 |
| Azure TTS (feedback and repeat targets about 150k characters; question audio cached, about 80k characters one-off) | $15 neural / $22 HD per 1M characters | $2.50-3.50 |
| Claude drill feedback (300 turns) | Opus $4/$20; Sonnet $2/$10; Haiku $0.10/$0.50 per 1M | Opus $12.60 / Sonnet $6.30 / Haiku $0.30 |
| Claude mock reports (8) | Opus 5.5 | $1.80 |
| Live voice (4 h) | realtime-2.1-mini (estimate) / GPT-Live-1.1 $3/h / realtime-2.1 about 3.2x mini | $6-10 / $12 / $20-30 |
| Vercel Hobby, Neon Free, Clerk Hobby, Upstash Free, Sentry Free, Blob (under 1 GB), Workflows (under 50k events) | free tiers | $0 |
| Domain (optional) | | about $1 |

Totals for Mariya:
- Spec as written (Opus everywhere, realtime-mini): **about $39-46**. Over the cap even before visitors.
- **Recommended (Sonnet drills, Opus reports, realtime-mini): about $32-37** with Azure HD; with GPT-Live about $36-39.
- With Haiku drills (if the eval passes): **about $26-31**.

Plus the **visitor pool of $5**, enforced by the guard. With the recommended setup and realtime-mini, the total is about $37-40. With Haiku drills there is room for GPT-Live. If the estimate runs high in the first month, the first levers are fewer Azure minutes in mock (score her turns only) and Haiku drills.

Caveats: the Azure STT price could not be read from Microsoft's page (placeholders); the realtime-mini per-hour figure is my token estimate (third-party sources say about $0.015/min, which is lower). Log real `UsageEvent` costs in the first week and re-check.

## 6. Sources

OpenAI
- GPT-Realtime-2.1 mini model page (pricing, endpoints): https://developers.openai.com/api/docs/models/gpt-realtime-2.1-mini
- Deprecations (realtime-mini 2027-01-20, TTS 2027-01-06): https://developers.openai.com/api/docs/deprecations
- Realtime conversations (60-minute sessions, VAD, truncation, voices): https://developers.openai.com/api/docs/guides/realtime-conversations
- WebRTC guide (unified interface, `/v1/realtime/calls`): https://developers.openai.com/api/docs/guides/voice-webrtc
- Server-side controls / sideband: https://developers.openai.com/api/docs/guides/voice-server-controls
- Client secrets reference (`expires_after`, multiple sessions per secret): https://developers.openai.com/api/reference/resources/realtime/subresources/client_secrets/methods/create
- Sideband 404 with ephemeral keys (community, Sep 2026): https://community.openai.com/t/ephemeral-keys-trigger-realtime-sideband-404-errors/1396002
- GPT-Live guide and model page: https://developers.openai.com/api/docs/guides/live , https://developers.openai.com/api/docs/models/gpt-live-1.1
- Third-party realtime cost estimates: https://www.forasoft.com/blog/article/openai-realtime-api-pricing , https://www.eesel.ai/blog/gpt-realtime-mini-pricing

Microsoft Azure
- How to use pronunciation assessment (30 s, continuous, prosody en-US, unscripted): https://learn.microsoft.com/en-us/azure/ai-services/speech-service/how-to-pronunciation-assessment
- Pronunciation assessment tool (scenarios, pricing table, content scores): https://learn.microsoft.com/en-us/azure/ai-services/speech-service/pronunciation-assessment-tool
- Compressed audio input ("The Speech SDK for JavaScript does not support compressed audio"): https://learn.microsoft.com/en-us/azure/ai-services/speech-service/how-to-use-codec-compressed-audio-input-streams
- Quotas and limits: https://learn.microsoft.com/en-us/azure/ai-services/speech-service/speech-services-quotas-and-limits
- Voices and styles: https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support?tabs=tts
- Token validity (10 minutes): https://learn.microsoft.com/en-us/azure/ai-services/speech-service/rest-text-to-speech
- Speech pricing page (amounts not rendered): https://azure.microsoft.com/en-us/pricing/details/speech/
- STT and add-on price (secondary): https://learn.microsoft.com/en-us/answers/questions/5608069/pricing-and-usage-of-pronunciation-assessment-feat , https://www.developersdigest.tech/models/speech/azure
- HD TTS price change to $22: https://techcommunity.microsoft.com/blog/azure-ai-foundry-blog/azure-speech-%E2%80%93-neural-hd-text-to-speech-recent-voice-updates/4505380

Google
- Gemini API pricing (Live models, free tier data use): https://aistudio.google.com/docs/pricing
- Live session limits (secondary): https://www.cekura.ai/blogs/gemini-live-api

Pronunciation alternatives and TTS alternatives
- Speechace spontaneous speech: https://api-docs.speechace.com/features/spontaneous-activities
- Pricing comparison (vendor-authored, Nov 2026): https://api.toneperfect.app/blog/pronunciation-assessment-api-pricing-compared/
- ElevenLabs API pricing (secondary): https://micdrop.dev/blog/elevenlabs-api-pricing-voice-agent

Anthropic
- Model IDs, prices, Opus 5.5 behavior (claude-api skill reference, cached 2026-11-03); live: https://platform.claude.com/docs/en/about-claude/pricing

Vercel, Neon, Clerk, Upstash
- Private Blob GA: https://vercel.com/changelog/vercel-private-blob-is-now-generally-available
- Signed URLs and presigned uploads: https://vercel.com/docs/vercel-blob/vercel-signed-urls
- Functions limits (300 s Hobby, 4.5 MB body): https://vercel.com/docs/functions/limitations
- Workflows and pricing and limits: https://vercel.com/docs/workflows , https://vercel.com/docs/workflows/pricing
- Neon free plan: https://neon.com/faqs/free-plan-limits-and-quotas
- Neon + Prisma 7 (pin @7, adapter): https://neon.com/docs/guides/prisma
- Clerk pricing: https://clerk.com/pricing
- Upstash pricing: https://upstash.com/docs/redis/overall/pricing
