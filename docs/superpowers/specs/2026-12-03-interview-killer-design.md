# Interview Killer: Design

Date: 2026-12-03
Owner: Mariya Kindrat
Status: v5 (2026-12-04). Approved by Mariya on 2026-12-04, together with the 17-task Phase 1 plan. v5.1 (2026-12-07): provider spike results applied (`docs/reviews/2026-12-05-provider-spike.md`; decisions 0002, 0003, 0006, 0009).

v4 applied the architecture review `docs/reviews/2026-12-03-architecture-phase-1.md`. v5 applies Review A (`docs/reviews/2026-12-04-review-a-spec-decisions.md`), Mariya's answers O1-O5, the spec-level contracts from Review B (`docs/reviews/2026-12-04-review-b-phase-1-plan.md`), and decision records 0001-0011 in `docs/decisions/`.

## 1. Intent

A voice-first web app for practicing job interviews out loud, **as close as possible to a real human interview**. Two purposes:

1. **For Mariya, first:** prepare for junior full stack developer interviews using her own interview guide (`/Users/mariakindrat/Desktop/resume/cv/interview_guide/*.md`), and improve her spoken **American English** (pronunciation, sentence structure, fluency, tone) together with her technical knowledge.
2. **As a portfolio project:** deployed publicly, built to professional standards with the stack on her resume.

An AI interviewer (a senior software developer persona) talks with her by voice, listens, pushes back, gives feedback on content and language, and can make her repeat a single sentence until it is said correctly.

**Cost stance (owner, 2026-12-04):** "remember the app only for me even though it should be prod ready as it goes to portfolio, so costs are ok." Mariya is the primary user; quality beats cost savings for her use. The owner budget and the visitor pool are a safety net against runaway bills and demo abuse, not a design driver. Visitor features stay minimal.

## 2. Goals

- Navigable list of all parts, topics and questions (left side).
- Three practice modes:
  - **Drill** (turn by turn): one question, answered as many times as wanted, with scored feedback after each answer.
  - **Topic** (turn by turn): all questions of one topic or part, in order or shuffled.
  - **Mock interview** (live conversation): timed (she picks duration and parts); a natural voice call where the interviewer asks, listens, asks follow-ups (interrupts where the provider allows, see 0003); a full report afterwards.
- Feedback in four areas: **content** (vs. the guide's reference answer), **pronunciation** (word and sound scores, American English), **grammar and phrasing** (corrections and a more natural version), **delivery** (fluency, pace, fillers, tone).
- **Sentence repeat loop:** a target sentence (her corrected sentence or a model phrase) is said again and scored each time until a target score is reached or she stops. Available after any drill answer and from the mock report.
- **Changeable interviewer:** voice (several American English voices) and temperament (kind, neutral, tough). Temperament changes wording, pressure and behavior, never the honesty of the scores.
- **Progress:** every attempt and score saved; progress over time per question and per skill.
- **Editable question bank:** topics and questions can be added, edited, reordered and removed in the app at any time, without losing practice history.
- Deployed and secure, with guarded spend (0004): an **owner budget** (default $34, about $40 in total with the visitor pool) that Mariya may raise in config, since costs are OK for her use (O1), and a **visitor pool of $5/month that is a hard limit**.
- **Production ready at scale:** one user today, but built so it could serve millions without a redesign (see 16).

## 3. Non-goals (first release)

- Native mobile apps (the web app must still work in phone browsers; desktop is the main target).
- Languages other than American English.
- Live coding exercises.
- Visitors creating or editing question sets (0005).

## 4. Anti-goals

- Vague or always-positive feedback.
- Silent waits without a visible state (listening, scoring, thinking, speaking).
- Exposing her private guide content (weaknesses, salary notes, project gaps) to anyone else.
- Spend past the visitor pool, or paid work past a budget without a clear block; strangers draining credits.
- Provider keys or client secrets reaching the browser.
- Overengineering. Simple modules, small steps, each tested.

## 5. Constraints

- Stack from her resume: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, shadcn/ui (Radix), PostgreSQL on Neon, Prisma 7, Clerk, Vercel, Vercel Blob, Zod 4, Vitest, React Testing Library, Playwright, GitHub Actions, Sentry.
- Latest stable APIs as of December 2026. npm for the app; any Python helper scripts via `uv run`. Node LTS 22 or newer.
- **Prisma pinned to `@7`** on every Prisma package (`prisma@latest` points to a Prisma 8 prerelease); Neon adapter `@prisma/adapter-neon`.
- **Vercel Hobby limits** (personal, non-commercial): functions stop at 300 s, request bodies max 4.5 MB, Blob 1 GB and 2,000 uploads a month (passing either locks Blob for 30 days, so only mock recordings are stored, 0011), cron daily only. Long work runs in Vercel Workflows (steps up to 300 s, `sleep` free); large uploads go straight to Blob with presigned URLs.
- No emojis in code or logs. Short modules, clear names.
- Every step tested, reviewed and approved by Mariya before the next.
- **Frontend first**, with mocked services and audio, then the backend and providers. A provider spike (0008) comes after Phase 1 Tasks 1-2 and before the client interfaces are built.
- **Provider accounts (O5):** before the spike Mariya buys prepaid OpenAI and Anthropic credits (auto-recharge off) and creates a paid-tier **S0** Azure Speech resource (F0 allows only 1 concurrent request).
- The repository will be public (portfolio): the private guide and anything derived from it must never be committed.

## 6. Approaches considered

| | How it works | Trade-offs |
|---|---|---|
| A. Live only | Speech-to-speech model for everything | Most natural; no measured pronunciation scores; repeat loop hard to control; most expensive. |
| B. Turn by turn only | Record answer -> pronunciation scoring -> Claude feedback -> spoken feedback | Measurable, precise repeat loop, cheapest, testable; pauses between turns, no interruptions. |
| **C. Both (chosen)** | B for drill and topic; A for mock interview, with Azure scoring her speech live during the call | Real-interview feel where it matters plus measurable correction where it matters; about 30-40% more work. |

**Picked: C**, by Mariya (0001). Both modes share one session, turn, persona and `SpeechScorer` model.

## 7. Architecture

```text
Browser (Next.js client)
  - Topic tree, practice screens, settings, progress, reports
  - Audio capture (0010): one mic stream -> AudioWorklet -> 16 kHz 16-bit mono PCM
      -> level meter, Azure scorer (streaming, in the browser), local WAV buffer
  - Drill/Topic: Azure Speech SDK scores while she speaks (short-lived token);
    then sends transcript + scores (no audio) for feedback; plays interviewer
    audio requested by typed reference
  - Mock: WebRTC to the live voice model; the SDP is exchanged through our
    server (no secret in the browser, 0009); Azure scores her mic track live
    in parallel (0007); the timer follows the server's deadline
        |
Next.js server (Route Handlers on Vercel Hobby; every route: Clerk auth, Zod,
                ownership checks, spend guard before any paid call)
  - /api/limits                   what this user may do now, per mode: drill (scoring
                                  tokens left today) and mock (minutes, tiers); blocked
                                  reason, reset time, owner 75% warning
  - /api/sessions                 start a drill or topic session -> { sessionId }
  - /api/speech/token             Azure token (10 min), reserved as 10 min of speech;
                                  counts one scoring token (answer or repeat)
  - /api/tts                      typed reference -> server builds text -> Azure HD audio
                                  (question audio cached in Blob on first play)
  - /api/turns                    sessionId + transcript + scores -> Claude feedback -> save
                                  (idempotent by client attemptId)
  - /api/repeats                  sessionId + transcript + scripted scores -> save (no Claude)
  - /api/realtime/calls           SDP offer -> provider call with API key ->
                                  { sessionId, sdpAnswer, endsAt }; starts deadline workflow
  - /api/realtime/calls/[id]/end  server hangs up the call (404 = already ended)
  - /api/mock/[id]/transcript     end-of-call upload: interviewer captions + utterance
                                  scores (Zod, ownership, idempotent); starts the report job
  - /api/mock/[id]/report         report status and body; retry when failed
  - Workflows (Vercel)            call deadline: sleep(limit + grace), REST hangup, settle
                                  cost (duration x rate), then wait a transcript grace
                                  period, else report failed (`no-transcript`);
                                  mock report: one Claude call with retries
  - Interview engine              pure TypeScript: plans, order, follow-up rules,
                                  mock timing, repeat-loop rules (unit tested)
        |
Providers (each behind a small interface)
  - SpeechScorer   Azure AI Speech Pronunciation Assessment in the browser, PCM stream;
                   S0 tier; continuous unscripted for answers and the mock (accuracy,
                   fluency, prosody; no completeness), scripted single-shot
                   (`recognizeOnceAsync`, miscue on) for repeats (adds completeness,
                   miscues; continuous mode has no miscue); en-US word, syllable and
                   phoneme detail
  - VoiceSynth     Azure HD neural voices (shortlist in 0006), streamed; temperament through
                   wording only, no SSML pacing (0006)
  - LiveTransport  GPT-Live-1.1 (`gpt-live-1.1`, 0003); neutral tiers `standard` | `premium`
                   (mapping open until Phase 4); startCall / endCall on the server
                   (create = JSON `POST /v1/live/sessions` with the SDP offer;
                   close = `POST /v1/live/sessions/{id}/hangup`; no sideband in v1)
  - FeedbackModel  Claude Sonnet 5.5 (`claude-sonnet-5-5`) for drill feedback, Claude Opus 5.5
                   (`claude-opus-5-5`) for mock reports (0002); structured outputs
                   (`output_config.format`, Zod), explicit effort, refusal fallbacks
  - Storage        Neon Postgres via Prisma 7 (Neon adapter); private Vercel Blob
                   (pathnames stored, short signed URLs on read): cached question
                   audio and Mariya's mock recordings only (0011)
  - Monitoring     Sentry
```

**Why a pronunciation service:** speech-to-text silently "fixes" mispronounced words, so a text-only model cannot judge pronunciation. Azure returns real per-word and per-sound scores, which make the repeat loop and progress charts meaningful. In the mock, the live model's remarks are impressions; the measured scores come from the parallel Azure stream.

**Tone and delivery:** judged from the transcript plus Azure's fluency, prosody and break data. In mock mode the live model also hears tone and reacts during the call; the report combines both.

**Interruptions:** only in mock mode. The spike showed that neither candidate model cuts off a rambling answer (GPT-Live is full duplex but only backchannels), so the UI does not promise interruptions; she can still barge in on the interviewer. In drill/topic mode the tough persona comments on long answers after the turn; the answer time limit stops capture.

**Claude calls:** untrusted text (question, reference answer, her transcript) is delimited user content, never the system prompt. No forced `tool_choice` (400 on these models); thinking stays adaptive and effort is set per route. Every response checks `stop_reason`; server-side fallbacks (`fallbacks: "default"`) handle refusals. Output is validated with Zod and never shown to another user.

**End of a mock call (0007, 0009):** the server never sees the conversation. The browser holds the interviewer captions and her scored utterances and posts them to `/api/mock/[id]/transcript` when the call ends (user-ended or time-up). That upload starts the report job; `/end` only hangs up. If no upload arrives within the transcript grace period after the deadline hangup, the report is `failed` with reason `no-transcript`. The transcript is client-reported, which is acceptable because the report only affects the caller.

**Client contracts (shared with the Phase 1 plan, Review B):**

- Drill and topic answers belong to a `PracticeSession`: `PracticeClient.startSession({ mode: "drill" | "topic", persona, topicId? })` returns `{ sessionId }`; `submitTurn` and `submitRepeat` carry `sessionId`.
- Limits are per mode: `limits.drill` (scoring tokens left today, `scoringLeftToday`; every Azure scoring session, answer or repeat, uses one) and `limits.mock` (minutes and tiers offered now). Each mode has its own `blocked` reason (`daily-quota` | `spend-cap` | `demo-budget`) and `resetsAt`; the owner also gets `spendWarning` at 75%.
- A paid call refused at request time (token, turn, speech, call start) throws a typed `LimitReachedError { reason, resetsAt }` on the client, never a generic failure. The UI shows the blocked state, never Retry.
- The question file (YAML) has one schema, `QuestionSetFileSchema`: parts > topics > questions with `key`, `prompt`, `referenceAnswer`, `keyPoints`, `kind`; no ids or versions. Re-import matches questions by `key`.

### Database (Prisma 7 + Neon): needed

- Deployed and multi-user: state can't live in the browser.
- Progress tracking needs every attempt and score.
- The spend guard needs a transactional ledger.
- The private question bank can't be in the public repo, so it is imported into the database.

### Data model (first version)

- `User` (Clerk id, role `owner` | `visitor`; owner = `OWNER_CLERK_USER_ID` env, checked on the server), `UserSettings` (voice, temperament, live tier, answer limit, hide question text, privacy consent time)
- `QuestionSet` (owner user, visibility `private` | `public`), `Part` -> `Topic` -> `Question` (prompt, reference answer, key points, kind `technical` | `behavioral` | `project-story`, position, stable key, archived), `QuestionVersion` (prompt and reference answer snapshot). Parts and topics are archived, not deleted, when any of their questions has history.
- `PracticeSession` (user, mode `drill` | `topic` | `mock`, persona, voice, live tier, provider call id, `endsAt`, end reason, started/ended; mock only, owner only: recording pathname and `recordingDeleteAfter`, nullable, 0011)
- `Turn` (session, question version, interviewer text, order, `interrupted` flag; follow-ups are turns)
- `Attempt` (id generated by the client as the idempotency key; turn, question version, kind `answer` | `sentence-repeat`, transcript, target sentence, duration; no audio is stored for answers or repeats, 0011)
- `PronunciationScore` (attempt; mode `scripted` | `unscripted`; accuracy, fluency, **completeness nullable**, **prosody nullable**; per-word JSONB with error type `none` | `mispronunciation` | `omission` | `insertion` | `unexpected-break` | `missing-break` | `monotone`, syllables and phonemes)
- `Feedback` (attempt; content verdict, missing points, grammar corrections, better phrasing, delivery notes, sentence to repeat; Zod-validated JSON)
- `MockReport` (session; status `pending` | `ready` | `failed`; report JSON; failure reason `no-transcript` (no Retry) | `generation-failed` (Retry))
- `SpendLedger` (month, budget `owner` | `visitor`, cap, reserved, spent; unique on month and budget; the month's row is created on first use with `INSERT ... ON CONFLICT DO NOTHING` in the reserve transaction)
- `UsageEvent` (user, budget, provider, units, estimated cost, actual cost, reservation id, status `reserved` | `settled` | `released`, provider request id, created at)

### Question bank

Question sets belong to users. Mariya's guide becomes her private set; the demo set is a public, read-only set. Visitors cannot create sets in v1 (0005); the model still supports it.

1. **Start:** a one-time import script reads the guide and produces a structured question file (YAML in the `QuestionSetFileSchema` shape: parts, topics, questions with stable `key`, reference answers, key points), including "Tell me about [project]" questions from the project stories and behavioral questions. Template answers with placeholders are marked. Mariya reviews it, then it is imported into her private set. The file stays outside the repository (git-ignored).
2. **After that, the app is the source of truth:** an in-app editor to add, edit, reorder, archive and delete parts, topics and questions. Editing a question keeps its history (attempts point to a question version). Deleting is a soft delete (archive) when attempts exist.
3. **YAML import/export** of any set, for bulk edits and backup. Re-import matches questions by stable key, so history is kept.
4. The public demo set (generic React/JavaScript/behavioral questions) is committed and seeded.

## 8. Interviewer persona

- **Voice:** a short list of en-US voices, previewable. Drill/topic uses Azure HD voices; mock uses the live model's voices. Server config maps each persona voice to both (`{ id, label, azureVoice, liveVoice }`).
- **Temperament:**
  - `kind`: encouraging, slower, gives hints, praises what was right.
  - `neutral`: professional and brief.
  - `tough`: short, skeptical, presses with follow-ups, minimal praise; in mock mode it does not interrupt rambling answers (no model does it reliably, see 7).
- Implemented through the instructions given to Claude and the live model. No speaking styles, no SSML pacing (tested in the spike and inaudible, 0006). Scores never depend on temperament.

## 9. Flows

**Drill / Topic turn**

1. Interviewer speaks the question (cached audio; text can be hidden for listening practice). If audio fails, the text is shown and the turn continues.
2. Before the first recording ever, a short privacy notice asks for consent.
3. She holds the talk button (or Space) and answers; live level meter; time limit. Azure scores the PCM stream while she speaks.
4. On release: final transcript and scores -> server -> Claude feedback -> saved. If scoring fails, Retry rescores the local WAV; if feedback fails, Retry resends the same transcript and scores (same attempt id).
5. Transcript shown with weak words colored by score (with text labels); four feedback cards. She can replay her answer right away from the local buffer; it is not stored (0011).
6. Interviewer speaks a short version of the feedback in its temperament.
7. Options: **Repeat sentence** (scripted single-shot scoring loop until target score or stop; each attempt uses one scoring token; replayable in the browser, not stored; no Claude call), **Answer again**, **Next**. Leaving the screen or choosing another question ends the drill; topic mode has **End**.

**Mock interview**

1. She picks duration and parts (from what `/api/limits` allows), voice, temperament, tier.
2. The server checks limits and spend, reserves the maximum cost, builds the question plan from sets she may read, creates the live call with its API key and returns the deadline (0009).
3. Natural conversation: questions, follow-ups, a closing ("Do you have any questions for me?"). Azure scores her speech live. For Mariya only, the call is recorded compressed (Opus) and uploaded once at the end (0011).
4. At the deadline the server hangs up the call; she can also end it. The browser then uploads the captions and utterance scores to `/api/mock/[id]/transcript`, which starts the report job. The report page shows "Preparing your report" until it is ready, or an error with Retry (or `no-transcript` if the upload never arrived).
5. Report: overall impression, per-question content verdicts, language corrections, delivery, pronunciation scores, sentences to practice. Each sentence opens the repeat loop.

## 10. Frontend (designed first)

```text
+----------------------+-----------------------------------------------+
| Search               |  Drill | Topic | Mock      Voice  Tone  Timer |
|                      +-----------------------------------------------+
| v 2 Frontend         |  [Interviewer: speaking...]                    |
|   v React      3/12  |  "What is the difference between useEffect    |
|     - Q1  done       |   and useLayoutEffect?"   (show / hide text)  |
|     - Q2  82         |                                               |
|     - Q3             |            ( Hold to answer  [Space] )        |
|   > Next.js    0/8   |                                               |
| > 3 State            |  You: "useEffect runs AFTER the browser..."   |
| > 4 Backend          |  [Content] [Pronunciation] [Grammar] [Delivery]|
|                      |  Repeat: "It runs after the browser paints." |
| Progress   Reports   |  ( Repeat sentence ) ( Again ) ( Next )       |
+----------------------+-----------------------------------------------+
```

- Left: collapsible tree (part -> topic -> question), search, best score and completion per question, keyboard navigation; a drawer on small screens.
- Main: interviewer panel with clear states (speaking, listening, scoring, thinking), push-to-talk, transcript, feedback cards, repeat panel. Mock mode shows a call screen: server-driven timer, interviewer status, mute, end call, live captions toggle.
- **Limits states**, per mode (drill and mock separately): daily quota reached, spend cap reached, demo budget used up; each with the reason, when it resets, and Hold to answer or Start call disabled. A refusal in the middle of a turn shows the same blocked state, never Retry. The mock setup offers only the minutes and tiers the server allows. Mariya sees a warning at 75% of her budget.
- **Report states:** pending (polling), ready, failed with Retry.
- **Privacy notice** before the first recording.
- Pages: `/practice` (drill and topic), `/mock` (setup and call), `/mock/report/[id]`, `/progress` (Recharts charts per skill and question, attempt history, and mock reports with status at `#reports`), `/settings`, `/bank` (question bank editor).
- Tailwind CSS 4 + shadcn/ui on Radix; full keyboard use, visible focus, `aria-live` announcements for turn states, reduced-motion support, WCAG 2.2 AA target.
- Phase 1 uses mocked providers (fake scores, generated speech, a scripted fake mock call, switchable mock scenarios for limits and failures) so the whole UI is built, tested and approved before any paid API is connected.

## 11. Access, security and cost

- **Anyone can sign in** (Clerk) to the public demo set; Mariya's private set is visible only to her. Authorization is checked on every server read and write (ownership), not only in middleware (`proxy.ts` in Next 16).
- **Visitors (0005):** demo set read-only; per mode, while the visitor pool lasts: 6 Azure scoring tokens per day for drills and topics (every answer, repeat attempt and rescore uses one, O4) and one 3-minute mock call per day on the `standard` tier; recordings never stored. Clerk captcha, waitlist mode as an emergency switch, per-IP rate limit in Phase 5.
- **Spend guard (0004):** atomic reserve-then-settle on `SpendLedger` at every point money is spent (`/api/speech/token`, `/api/tts`, `/api/turns`, `/api/realtime/calls`, report job start). Owner budget default $34 (warning at 75%); not a hard ceiling, Mariya may raise it in config (O1). Visitor pool $5, a hard limit. Caps in config. Live calls reserve `limit + grace` minutes and settle from duration x a configured rate. Anthropic and OpenAI on prepaid credits with auto-recharge off (the hard stop); Azure (S0) is postpaid and only alerts: an Azure budget alert goes to Mariya only, no automatic key disabling (O3).
- **No secrets in the browser:** the Azure token (10 minutes, issued per scoring session, answer or repeat, never to signed-out users) is the only short-lived credential the browser gets. Live calls are created by the server (0009). `/api/tts` accepts typed references only, never free text (0006).
- **Never trust client-sent plans:** the server rebuilds mock question plans from sets the user may read.
- Zod validation on every route; rate limiting on API routes.
- **Recordings (0011):** only Mariya's mock call recordings are stored, compressed (Opus via MediaRecorder), in private Blob under a `userId/` prefix, pathnames in the database, 5-minute signed GET URLs after an ownership check; deleted automatically after 30 days. Drill and repeat answers can be replayed right away in the browser but are never stored. Visitors' recordings are never stored. A short privacy notice and consent before the first recording.
- No provider free tier that trains on submitted data.

**Estimated monthly spend** (December 2026, partly from third-party price sources; verify in the first week with real `UsageEvent` costs). Mariya's use (about 20 drill hours, 4 mock hours): Azure scoring about $15, Azure HD TTS $2.50-3.50, Claude (Sonnet drills, Opus reports) about $8, live voice $6-12 depending on provider. Total about **$32-39**, plus the $5 visitor pool. This can pass the $34 default owner budget; that is accepted (O1): Mariya raises her budget rather than lowering quality.

## 12. Quality

- Unit (Vitest): question import, interview engine (plans, order, follow-ups, mock timing, repeat-loop rules), drill machine (two-stage processing and retry), PCM helpers (downsample, level, WAV), schemas, spend guard (month-row upsert, reserve, settle, refuse, release), score aggregation.
- Component (React Testing Library): tree, talk button states, feedback cards, limits banner, privacy notice, call screen, report pending and failed states.
- End-to-end (Playwright, Chromium fake microphone) with mocked providers: drill loop, retry, repeat loop, mock call to report, limits reached; axe accessibility checks on every page.
- Provider eval (Phase 3): 20 demo answers to compare Claude models and effort levels.
- CI on GitHub Actions: lint, type-check, unit, e2e; Vercel preview deployments on a Neon branch each.
- Each implementation step: tests pass, reviewed, approved by Mariya before the next.

## 13. Decided by Mariya

- Personal tool first, and portfolio; built for production and deployed. Costs are OK for her use; the budgets are a safety net (2026-12-04).
- Approach C: live mock interview plus scored turn-by-turn drills (0001).
- Experience as close as possible to a real human interview.
- Frontend first, then the rest; provider spike before Phase 1 Task 3 (0008).
- Answers recorded and analyzed; the interviewer can make her repeat one sentence until correct.
- Voice and temperament changeable; American English; Azure HD voices for drills (0006).
- Anyone can sign in and use the demo, read-only (0005); visitor quota counts every Azure scoring token: answers, repeats and rescores (O4).
- Budgets (0004, O1): owner budget default $34, not a hard ceiling ("costs are ok"); visitor pool $5, a hard limit. Azure budget alert to Mariya only, no automatic key disabling (O3).
- Recordings (0011, O2): only her mock recordings are stored, compressed, 30 days with automatic deletion; drill and repeat answers replay in the browser only; question audio cached on first play; visitor recordings never stored.
- Before the spike she buys prepaid OpenAI and Anthropic credits and creates an S0 Azure Speech resource (O5).
- Claude Sonnet 5.5 for drill feedback, Opus 5.5 for mock reports; Haiku 5.5 evaluated later (0002).
- Live provider GPT-Live-1.1, picked after a listening test against gpt-realtime-2.1-mini (0003).
- Mock pronunciation scored live in the browser; the end-of-call transcript upload starts the report (0007).
- Accepted via review approval: server-controlled live calls with a Workflow deadline and REST hangup, no sideband (0009); raw PCM capture and streaming scoring (0010).
- Questions and topics editable over time; productive for daily personal use.
- Production ready, following best practices, able to scale to millions of users.

## 14. Calls made by the designer (to check)

- Question bank built once into a reviewed YAML file kept out of the repo, then imported; project stories and behavioral questions included.
- Interruptions only in mock mode; drill/topic has an answer time limit.
- Mock feedback held until the end (like a real interview).
- Repeat pass rule: accuracy at or above target and no `mispronunciation`, `omission` or `insertion` word errors; break and monotone errors are shown but do not block a pass.
- Project location: `/Volumes/mary_ssd/interview_killer`.

## 15. Left to the builder

- Component breakdown and file layout within the layout above.
- Exact voices (from the spike shortlist), repeat-loop target score (default 85 accuracy), the transcript grace period, retention periods beyond those above.

## 16. Built to scale (production practices)

Today one user; the design must not need a rewrite to serve many.

- **Stateless servers:** all state in Postgres, Blob, Workflows or the providers; any request can run on any instance.
- **Database:** Neon with pooled connections (Prisma Neon adapter), indexes on every foreign key and on the hot queries (user's sessions by date, attempts by question), cursor pagination everywhere, no unbounded queries. A Neon branch per preview deployment.
- **Heavy and long work off the request path:** Vercel Workflows for the mock report (retries, status) and the live call deadline. Steps stay under 300 s; runs receive ids, not private text, and auto-delete.
- **Limits per user and globally:** per-user daily quotas and the transactional spend guard in Postgres; limits in config so tiers can be added later. A shared rate-limit store (Upstash) only in Phase 5, for per-IP limits.
- **Provider calls:** timeouts, retries with backoff for transient errors, idempotency keys on attempt writes, graceful messages when a provider is down.
- **Security:** ownership checks in every data access function, Zod at every boundary, private Blob through signed URLs, secrets only in server env, Dependabot, security headers.
- **Observability:** Sentry errors and traces, structured logs with request ids, usage and cost views from `UsageEvent`.
- **Data rights:** a user can export and delete their data; the Clerk `user.deleted` webhook deletes rows, Blob objects by prefix and Workflow run data.
- **Delivery:** CI gates (lint, types, unit, e2e, accessibility), preview deployments per pull request, migrations reviewed and applied in CI. Feature switches through env config (no flag service yet).
- **Out of scope for now, designed for:** billing and paid plans, teams/organizations, internationalization of the UI. The README says "designed to scale out", not "millions of users".
