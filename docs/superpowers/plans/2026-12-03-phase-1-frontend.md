# Interview Killer Phase 1: Frontend on Mocked Services

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the complete Interview Killer interface (topic tree, drill, sentence repeat loop, topic mode, live mock call screen and report, limits states, progress, settings, question bank editor) running on mocked services, fully tested, with client interfaces that later phases implement without changing the UI.

**Architecture:** A Next.js 16 App Router app. All UI talks to three client interfaces, `PracticeClient`, `QuestionBankClient` and `SettingsClient`; Phase 1 ships mock implementations injected through React context, and later phases swap in implementations that call the server. Audio is captured as raw 16 kHz PCM and streamed to a scoring session while she speaks (decision 0010); feedback is requested with transcript and scores, not audio. Live mock calls are created and ended by the server, which sets the deadline (0009); after a call the browser posts the transcript and its live scores, and the report goes from pending to ready or failed. Drill and repeat audio stays in the browser for replay only (O2). Turn and repeat logic live in pure TypeScript (`src/engine`) driven by reducers, unit tested without a browser. Domain types are inferred from Zod schemas.

**Tech Stack:** Next.js 16, React 19, TypeScript (strict), Tailwind CSS 4, shadcn/ui (Radix), Zod 4, dnd-kit (`@dnd-kit/core`, `@dnd-kit/sortable`), Recharts, `yaml`, Vitest + React Testing Library + jsdom, Playwright + axe-core, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-03-interview-killer-design.md` v5 (read sections 2, 7, 8, 9, 10 before starting). Decisions: `docs/decisions/` (0006, 0009, 0010 shape this plan). Roadmap: `docs/superpowers/plans/2026-12-03-roadmap.md`.

**Order:** Tasks 1-2, then the provider spike (decision 0008, roadmap step "Spike"), then Tasks 3-17 in order. If the spike changes an assumption, update the Interfaces of Tasks 4, 7 and 12 before starting Task 4.

**Revision:** 2026-12-04, after Review B (`docs/reviews/2026-12-04-review-b-phase-1-plan.md`) and the parts of Review A that touch the frontend, with Mariya's answers O2 (drill and repeat audio replayable in the session only, never uploaded; only her mock recordings stored) and O4 (every Azure scoring token counts toward a visitor's daily quota). The old Tasks 3, 7 and 10 are split in two each and the engine now comes before the clients, so tasks are renumbered 1-17.

**Task map:** 1 Scaffold. 2 Domain schemas. Spike. 3 Engine. 4 Practice client and mock. 5 Bank and settings clients. 6 Shell and tree. 7 Audio capture. 8 Drill screen. 9 Limits and privacy. 10 Repeat loop. 11 Topic mode. 12 Mock setup and call. 13 Mock report. 14 Settings. 15 Progress and reports. 16 Bank editor. 17 Accessibility pass.

## Global Constraints

- Latest stable versions as of December 2026; npm as package manager; Node LTS (22 or newer) pinned in `.nvmrc` and `engines`.
- TypeScript `strict: true`; no `any`; ESLint clean.
- No emojis in code, UI copy or logs. Short modules, one responsibility per file, clear names; comments sparing.
- American English UI copy.
- Accessibility target WCAG 2.2 AA: full keyboard use, visible focus, `aria-live` for turn states, reduced-motion support. Every page task's e2e spec runs axe (helper `tests/e2e/axe.ts` from Task 6, tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`).
- Repeat loop target score: 85 (accuracy), configurable. "Passed" is computed once, by `isRepeatPassed` (Task 3): the mock client in Phase 1 and the server from Phase 3. The UI shows `RepeatResult.passed` and never recomputes it.
- Temperaments: `kind` | `neutral` | `tough`. Modes: `drill` | `topic` | `mock`. Question kinds: `technical` | `behavioral` | `project-story`. Live tiers: `standard` (default) | `premium`.
- Mock durations and tiers come from `getLimits()` (owner: 10, 20, 30, 45 minutes and both tiers; visitor: 3 minutes, `standard`). The UI never hardcodes them.
- Limits are per mode (`limits.drill`, `limits.mock`). Every Azure scoring session (an answer, a repeat attempt, a rescore) uses one unit of `limits.drill.scoringLeftToday` (O4). A paid call refused at request time throws `LimitReachedError` (Task 4); the UI maps it to a blocked state with the reason and reset time, never to Retry.
- The UI never sends free text to be spoken: `speak` takes typed `SpeakRequest` references only.
- Recordings (O2): drill answers and repeat attempts stay in memory as a WAV `Blob` for replay in the current session only; they are never uploaded or stored (the only client call that receives one is `scoreRecording`, for a scoring Retry). Only Mariya's mock call recordings are stored (Phase 4: Opus via `MediaRecorder` on the same stream, in parallel with the PCM capture, 30-day retention); visitor recordings are never stored. The privacy notice says exactly this.
- Sessions, scoring sessions and live calls start only from a user action (a button or key handler), never from an effect on mount (React StrictMode runs effects twice in development). The one exception is the drill question audio played on mount: it is cached and cheap, and the effect cleanup stops playback.
- No private guide content in the repository. Phase 1 uses only the committed demo set. `private/` is git-ignored.
- Every task ends with: `npm run lint && npm run typecheck && npm test && npm run e2e` all green, a fresh review, and Mariya's approval before the next task.

## Review Focus

1. Microphone permission denied or no microphone: a clear, accessible message with how to fix it; the app does not crash or stay stuck in "recording". Test in Task 7.
2. Empty or near-silent capture (released under 0.5 s, or peak level below the silence threshold): "I didn't catch that, try again"; nothing is scored or submitted. Test in Task 7 (capture), Task 8 (drill) and Task 10 (repeat).
3. A step fails mid-turn: error state with Retry that re-runs only the failed step (scoring failed: rescore the local WAV; feedback failed: resend the same transcript and scores with the same `attemptId`). No lost answer, no second feedback request for a step that succeeded. Test in Task 3 (both reducers), Task 8 and Task 10.
4. Answer reaches the time limit while the button is still held: capture stops (Task 7) and scoring continues automatically to feedback without a release (Task 8).
5. A question is archived or edited while it has practice history or is in the current topic plan: history stays visible; archived questions leave future plans. Test in Task 3 and Task 16.
6. Limits reached (daily quota, spend cap, demo budget), up front or refused mid-turn (`LimitReachedError`): the reason and reset time are shown, Hold to answer and Start call are disabled, no Retry is offered, and nothing paid starts (`beginScoring` and `startMockCall` are never called). Test in Task 3, Task 9 and Task 12.
7. The server ends a live call (time-up, server-ended or error): the call screen ends cleanly, sends the transcript, and opens the report, which shows "Preparing your report" until ready; a failed report offers Retry when a retry can help. Test in Task 12 and Task 13.
8. Interviewer audio fails: the question text is shown and the turn continues. Test in Task 8.

## File Structure

```text
public/
  worklets/pcm-capture.js      AudioWorklet processor: posts Float32 frames
src/
  app/
    layout.tsx                 root layout (Server Component): MockClientsProvider, AppShell, skip link
    error.tsx                  app error boundary ("use client"; message and Try again)
    not-found.tsx              404 page with a link to Practice
    page.tsx                   redirects to /practice
    practice/page.tsx          drill + topic screen (reads searchParams, renders client children)
    mock/page.tsx              mock setup and call screen
    mock/report/[id]/page.tsx  mock report (polls while pending; unknown id shows "Report not found")
    progress/page.tsx          progress charts, reports list (the spec's "Reports"), question history
    settings/page.tsx
    bank/page.tsx              question bank editor
  domain/
    schemas.ts                 Zod schemas (single source of truth), DEFAULT_SETTINGS
    types.ts                   z.infer exports
    voices.ts                  VOICES (ids and labels; provider mapping is server config later)
    question-set-file.ts       toQuestionSetFile, parseQuestionSetYaml, stringifyQuestionSetFile
  engine/
    question-plan.ts           buildTopicPlan, plannedQuestionCount, MINUTES_PER_MOCK_QUESTION
    repeat.ts                  REPEAT_TARGET, isRepeatPassed
    drill-machine.ts           drillReducer, DrillState, DrillEvent
    repeat-machine.ts          repeatReducer, RepeatState, RepeatEvent
  client/
    practice-client.ts         PracticeClient interface, request types, LimitReachedError
    question-bank-client.ts    QuestionBankClient interface, HasHistoryError
    settings-client.ts         SettingsClient interface
    clients-context.tsx        ClientsProvider, useClients
    mock/
      MockClientsProvider.tsx  "use client": creates the three mock clients once, reads the scenario
      mock-store.ts            shared in-memory attempts, stats and reports (seeded)
      mock-practice-client.ts
      mock-call.ts             scripted fake MockCall on timers
      mock-question-bank-client.ts
      local-settings-client.ts localStorage implementation
      mock-results.ts          deterministic fake scores and feedback
      mock-scenario.ts         test switch (limits, failures) read from localStorage
      demo-set.ts              committed demo question set
  audio/
    pcm.ts                     pure helpers: downsampleTo16k, rmsLevel, isNearSilent, encodeWav, PcmSink
    use-audio-capture.ts       getUserMedia + AudioWorklet + sinks + level + limits; CaptureState, CaptureResult
    use-push-to-talk.ts        pointer and Space key handling
  features/
    shell/                     AppShell, Header, ModeTabs, PersonaPicker, PracticeHeading, PracticeView
    tree/                      QuestionTree, TreeSearch, filter-tree.ts, pick-set.ts
    session/                   use-session-starter.ts
    drill/                     InterviewerPanel, TalkButton, Transcript, FeedbackCards, AnswerPlayback, DrillActions, DrillScreen, use-drill-turn.ts
    limits/                    LimitsBanner, use-limits.ts
    privacy/                   PrivacyNotice, use-privacy-consent.ts
    repeat/                    RepeatPanel, use-repeat-loop.ts
    topic/                     TopicScreen, TopicSummary
    mock/                      MockSetup, MockView, CallScreen, use-call-state.ts, MockReportScreen, MockReportView, use-report-polling.ts
    progress/                  ProgressCharts, ReportsList, AttemptHistory, QuestionHistory
    settings/                  SettingsForm, use-settings.ts
    bank/                      BankEditor, PartEditor, QuestionForm, SortableList, download-text.ts
  components/ui/               shadcn components
tests/
  unit/ ...                    mirrors src (Vitest)
  e2e/ ...                     Playwright specs, axe.ts helper
```

---

### Task 1: Project scaffold, tooling and CI

**Files:**
- Create: Next.js app in `/Volumes/mary_ssd/interview_killer` (keep existing `docs/` and `CLAUDE.md`), `vitest.config.ts`, `vitest.setup.ts`, `playwright.config.ts`, `.github/workflows/ci.yml`, `.nvmrc`, `.gitignore` additions, `README.md` (3 lines for now)
- Test: `tests/unit/smoke.test.tsx`, `tests/e2e/smoke.spec.ts`

**Interfaces:**
- Produces: npm scripts `dev`, `build`, `lint`, `typecheck` (`tsc --noEmit`), `test` (`vitest run`), `test:watch`, `e2e` (`playwright test`).

- [x] **Step 1:** Run `npx create-next-app@latest --help` and use the current flags (Next 16 makes Turbopack the default; flags may have changed). Move `docs/` and `CLAUDE.md` aside, create the app in place with TypeScript, Tailwind, ESLint, App Router, `src/` directory, `@/*` alias and npm; move them back. Run `git init` and `git config core.fileMode false` (exFAT drive). Add `._*` and `.DS_Store` to `.gitignore`.
- [x] **Step 2:** Install dev tools: `vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom @playwright/test @axe-core/playwright`; run `npx playwright install chromium`. Run `npx shadcn@latest init` (neutral base color, CSS variables).
- [x] **Step 3:** Configure Vitest (jsdom, setup file importing `@testing-library/jest-dom/vitest`, `@` alias, include `tests/unit/**/*.test.ts?(x)`). Configure Playwright: `webServer` runs `npm run build && npm run start -- -p 3100`, baseURL `http://localhost:3100`, projects `desktop` (Desktop Chrome) and `mobile` (Pixel 7), Chromium launch args `--use-fake-ui-for-media-stream` and `--use-fake-device-for-media-stream`, permissions `["microphone"]`.
- [x] **Step 4: Write failing tests.** `smoke.test.tsx`: renders `PracticeHeading` (a small component in `src/features/shell/PracticeHeading.tsx`) and expects `getByRole("heading", { name: "Interview Killer" })`. Do not render the home page: it calls `redirect()`, which throws in RTL. Page components that become async (`searchParams` is a Promise in Next 16) cannot be rendered by RTL either, so unit tests always target the client children. `smoke.spec.ts`: `/` redirects to `/practice` and shows that heading.
- [x] **Step 5:** Run `npm test` and `npm run e2e`. Expected: FAIL (heading missing).
- [x] **Step 6:** Make `src/app/page.tsx` redirect to `/practice`; create `PracticeHeading` (an `h1` "Interview Killer") and render it from `src/app/practice/page.tsx`. Add `private/` and `.env*` (except `.env.example`) to `.gitignore`.
- [x] **Step 7:** Run `npm run lint && npm run typecheck && npm test && npm run e2e`. Expected: all PASS.
- [x] **Step 8:** Add `ci.yml`: on push and pull_request; jobs `lint` (lint + typecheck), `unit` (`npm test`), `e2e` (install Chromium, `npm run e2e`, upload `playwright-report` on failure); `concurrency` with `cancel-in-progress`; Node from `.nvmrc`; `npm ci`.
- [x] **Step 9: Commit** `chore: scaffold Next.js app with Vitest, Playwright and CI`.
- [x] **Step 10: Review gate.** Fresh review; show Mariya the running app and green checks; wait for approval.

### Task 2: Domain schemas and demo question set

**Files:**
- Create: `src/domain/schemas.ts`, `src/domain/types.ts`, `src/domain/voices.ts`, `src/client/mock/demo-set.ts`
- Test: `tests/unit/domain/schemas.test.ts`

**Interfaces:**
- Produces (Zod schemas, types are `z.infer` with the same names minus `Schema`):
  - `QuestionSchema` `{ id, key, topicId, prompt, referenceAnswer, keyPoints: string[], kind, position: int, archived: boolean, version: int }`
  - `TopicSchema` `{ id, partId, title, position, archived, questions: Question[] }`; `PartSchema` `{ id, setId, title, position, archived, topics: Topic[] }`; `QuestionSetSchema` `{ id, title, visibility: "private"|"public", editable: boolean, parts: Part[] }`
  - `PersonaSchema` `{ voiceId: string, temperament }`; `LiveTierSchema` `"standard"|"premium"`
  - `WordScoreSchema` `{ word, accuracy: 0-100, error: "none"|"mispronunciation"|"omission"|"insertion"|"unexpected-break"|"missing-break"|"monotone", phonemes?: { phoneme, accuracy }[] }`
  - `PronunciationScoreSchema` `{ mode: "scripted"|"unscripted", accuracy, fluency (0-100), completeness: 0-100 | null, prosody: 0-100 | null, words: WordScore[] }`
  - `ScoredSpeechSchema` `{ transcript, score: PronunciationScore, durationSec }`
  - `FeedbackSchema` `{ content: { verdict: "strong"|"partial"|"missing", covered: string[], missing: string[], notes }, grammar: { original, corrected, explanation }[], betterPhrasing, delivery: { pace: "slow"|"good"|"fast", fillerWords: string[], tone, notes }, sentenceToRepeat: string|null, spokenSummary }` (kept flat and simple: it becomes a Claude structured-output schema in Phase 3)
  - `AnswerResultSchema` `{ attemptId, questionId, questionVersion: int, speech: ScoredSpeech, feedback: Feedback }`
  - `RepeatResultSchema` `{ attemptId, speech: ScoredSpeech, passed: boolean }` (`passed` comes from `isRepeatPassed`, computed by the client implementation or the server, never by the UI)
  - `MockReportSchema`: discriminated union on `status`: `{ status: "pending", sessionId }` | `{ status: "failed", sessionId, reason: "no-transcript" | "generation-failed", message }` | `{ status: "ready", sessionId, startedAt, durationSec, overall, questions: { questionId, prompt, verdict, notes }[], language: Feedback["grammar"], delivery: Feedback["delivery"], sentencesToPractice: string[], score: PronunciationScore }`. `no-transcript`: the transcript did not arrive within the grace period after the call ended (Review A R3); a retry cannot help. `generation-failed`: the report job failed; `retryMockReport` runs it again.
  - `MockTranscriptSchema` `{ captions: { itemId, speaker: "interviewer"|"candidate", text, startSec: number }[], utterances: { startSec: number, speech: ScoredSpeech }[] }` (final captions only, plus the live Azure scores of her utterances with their offsets from call start; the browser posts it after the call; the Phase 4 plan maps utterances to turns)
  - `BlockReasonSchema` `"daily-quota"|"spend-cap"|"demo-budget"`
  - `DrillLimitsSchema` `{ scoringLeftToday: int | null, blocked: BlockReason | null, resetsAt: string | null }`. `scoringLeftToday` counts Azure scoring tokens (`/api/speech/token`): an answer, a repeat attempt or a rescore each use one (O4); `null` = no daily limit. Governs answers and repeats.
  - `MockLimitsSchema` `{ minutes: int[], tiers: LiveTier[], blocked: BlockReason | null, resetsAt: string | null }` (the minutes and tiers offered now; `minutes: []` means no call is available now)
  - `LimitsSchema` `{ role: "owner"|"visitor", drill: DrillLimits, mock: MockLimits, spendWarning: boolean /* owner, at 75% of budget */ }`. A visitor can be blocked in one mode and not the other.
  - `UserSettingsSchema` `{ persona: Persona, liveTier: LiveTier, hideQuestionText: boolean, answerLimitSec: 60|90|120|180, privacyAcceptedAt: string | null }`
  - `DEFAULT_SETTINGS: UserSettings` = `{ persona: { voiceId: VOICES[0].id, temperament: "neutral" }, liveTier: "standard", hideQuestionText: false, answerLimitSec: 120, privacyAcceptedAt: null }`
  - `SpeakRequestSchema` (discriminated union on `kind`): `{ kind: "question", questionId }` | `{ kind: "feedback", attemptId }` | `{ kind: "repeat-target", attemptId }` | `{ kind: "report-sentence", sessionId, index }` | `{ kind: "sample", voiceId }`
  - `QuestionSetFileSchema` (the YAML file format, shared by the Phase 1 mock import/export and the Phase 2 import script): `{ title, parts: { title, topics: { title, questions: { key, prompt, referenceAnswer, keyPoints: string[], kind }[] }[] }[] }`. No ids, versions, positions or archived flags: order in the file is the position; import matches existing questions by `key`.
  - `VOICES: { id: string; label: string; gender: "female"|"male" }[]` (4 entries; provider voices are mapped in server config in Phase 3)
  - `demoSet: QuestionSet` (2 parts, 4 topics, about 16 questions: JavaScript, React, behavioral, project-story; generic content, ids stable)

- [x] **Step 1: Write failing tests:** `demoSet parses with QuestionSetSchema`; `PronunciationScoreSchema rejects accuracy 101`; `PronunciationScoreSchema accepts completeness and prosody null`; `WordScoreSchema accepts every Azure error type`; `FeedbackSchema accepts sentenceToRepeat null`; `MockReportSchema accepts a pending report without a body`; `MockReportSchema rejects a failed report without a reason`; `MockTranscriptSchema accepts captions and scored utterances`; `LimitsSchema accepts a visitor blocked for mock but not for drill`; `DEFAULT_SETTINGS parses with UserSettingsSchema and uses the first voice`; `SpeakRequestSchema rejects free text`; `every demo question key is unique`; `demo set reshaped to the file shape parses with QuestionSetFileSchema` (map parts > topics > questions to `{ key, prompt, referenceAnswer, keyPoints, kind }` in the test; the reusable converter comes in Task 5).
- [x] **Step 2:** Run `npm test -- schemas`. Expected: FAIL (module missing).
- [x] **Step 3:** Implement the schemas, `DEFAULT_SETTINGS`, `VOICES` and `demoSet`.
- [x] **Step 4:** Run `npm test -- schemas`. Expected: PASS.
- [x] **Step 5:** Run `npm run lint && npm run typecheck && npm test && npm run e2e`. Expected: all PASS.
- [x] **Step 6: Commit** `feat: add domain schemas and demo question set`.
- [x] **Step 7: Review gate.**

### Provider spike (decision 0008)

Not a Phase 1 task: a throwaway branch run by the main session with Mariya's keys, after Task 2 and before Task 3. See the roadmap step "Spike" for what it measures. Results in `docs/reviews/<date>-provider-spike.md`; Mariya approves before Task 3 starts.

### Task 3: Interview engine

Moved before the clients so the mock practice client (Task 4) and, from Phase 3, the server compute "passed" with the same `isRepeatPassed`.

**Files:**
- Create: `src/engine/question-plan.ts`, `src/engine/repeat.ts`, `src/engine/drill-machine.ts`, `src/engine/repeat-machine.ts`
- Test: `tests/unit/engine/question-plan.test.ts`, `tests/unit/engine/repeat.test.ts`, `tests/unit/engine/drill-machine.test.ts`, `tests/unit/engine/repeat-machine.test.ts`

**Interfaces:**
- Consumes: Task 2 types only (`BlockReason`, `ScoredSpeech`, `PronunciationScore`, `AnswerResult`, `RepeatResult`, `Topic`, `Question`).
- Produces:
  - `buildTopicPlan(topic: Topic, opts: { shuffle: boolean; random?: () => number }): Question[]` (non-archived, by position unless shuffled)
  - `MINUTES_PER_MOCK_QUESTION = 4`; `plannedQuestionCount(minutes: number): number` (`max(1, floor(minutes / MINUTES_PER_MOCK_QUESTION))`). The setup screen shows only this count. The real mock plan is built on the server in Phase 4 (it contains private reference answers), so there is no client `buildMockPlan`.
  - `REPEAT_TARGET = 85`; `isRepeatPassed(score: PronunciationScore, target = REPEAT_TARGET): boolean` (accuracy >= target and no word with error `mispronunciation`, `omission` or `insertion`; break and monotone errors do not block)
  - `DrillState` =
    - `{ status: "idle" }` | `{ status: "asking" }` | `{ status: "ready"; notice?: "too-short" }`
    - `{ status: "blocked"; reason: BlockReason; resetsAt: string | null }`
    - `{ status: "recording"; attemptId: string }`
    - `{ status: "scoring"; attemptId: string; wav: Blob }`
    - `{ status: "thinking"; attemptId: string; wav: Blob; speech: ScoredSpeech }`
    - `{ status: "feedback"; result: AnswerResult; wav: Blob }` (the WAV stays in memory for replay only, O2)
    - `{ status: "error"; stage: "scoring"; attemptId: string; wav: Blob; message: string }` | `{ status: "error"; stage: "feedback"; attemptId: string; wav: Blob; speech: ScoredSpeech; message: string }`
  - `DrillEvent` = `{ type: "ASK" } | { type: "ASKED" } | { type: "SPEAK_FAILED" } | { type: "BLOCKED"; reason: BlockReason; resetsAt: string | null } | { type: "RECORD"; attemptId: string } | { type: "RECORDED"; wav: Blob } | { type: "TOO_SHORT" } | { type: "SCORED"; speech: ScoredSpeech } | { type: "FEEDBACK"; result: AnswerResult } | { type: "FAILED"; message: string } | { type: "RETRY" } | { type: "AGAIN" } | { type: "RESET" }`
  - `drillReducer(state: DrillState, event: DrillEvent): DrillState` (invalid events return the same state; `FAILED` records the current stage; `BLOCKED` is accepted from `asking`, `ready`, `recording`, `scoring`, `thinking` and `error`; `AGAIN` goes from `feedback` to `ready`; `RESET` goes to `idle` from any state). The sentence repeat loop is not part of this machine.
  - `RepeatAttempt = { result: RepeatResult; wav: Blob }` (WAV for replay only, O2)
  - `RepeatState` (every variant carries `attempts: RepeatAttempt[]`) =
    - `{ status: "ready"; notice?: "too-short" }` | `{ status: "recording"; attemptId: string }`
    - `{ status: "scoring"; attemptId: string; wav: Blob }` | `{ status: "saving"; attemptId: string; wav: Blob; speech: ScoredSpeech }`
    - `{ status: "passed" }` | `{ status: "blocked"; reason: BlockReason; resetsAt: string | null }`
    - `{ status: "error"; stage: "scoring"; attemptId: string; wav: Blob; message: string }` | `{ status: "error"; stage: "saving"; attemptId: string; wav: Blob; speech: ScoredSpeech; message: string }`
  - `RepeatEvent` = `{ type: "RECORD"; attemptId: string } | { type: "RECORDED"; wav: Blob } | { type: "TOO_SHORT" } | { type: "SCORED"; speech: ScoredSpeech } | { type: "RESULT"; result: RepeatResult } | { type: "FAILED"; message: string } | { type: "RETRY" } | { type: "BLOCKED"; reason: BlockReason; resetsAt: string | null }`
  - `initialRepeatState: RepeatState` (`{ status: "ready", attempts: [] }`); `repeatReducer(state: RepeatState, event: RepeatEvent): RepeatState` (`RESULT` appends the attempt and goes to `passed` when `result.passed`, else `ready`; invalid events return the same state). Closing the repeat panel is a UI action (unmount); there is no Stop event.

- [x] **Step 1: Write failing tests.**
  - Plans: `topic plan excludes archived questions`; `topic plan with shuffle and seeded random is deterministic`; `plannedQuestionCount is 5 for 20 minutes and 1 for 3 minutes`.
  - Repeat rule: `isRepeatPassed false at 84, true at 85 with no word errors, false at 90 with one mispronunciation, true at 85 with only a monotone word`.
  - Drill machine: `idle -ASK-> asking -ASKED-> ready -RECORD-> recording -RECORDED-> scoring -SCORED-> thinking -FEEDBACK-> feedback, and feedback keeps the wav`; `asking -SPEAK_FAILED-> ready`; `ready -BLOCKED-> blocked with reason and resetsAt, and RECORD is ignored`; `BLOCKED during thinking goes to blocked and RETRY is ignored`; `recording -TOO_SHORT-> ready with notice too-short, and the next RECORD clears it`; `FAILED in scoring -> error stage scoring keeps wav`; `FAILED in thinking -> error stage feedback keeps speech and wav`; `RETRY from a scoring error -> scoring with the same wav and attemptId`; `RETRY from a feedback error -> thinking with the same speech and attemptId`; `feedback -AGAIN-> ready`; `RESET from feedback and from error -> idle`; `RECORD in feedback is ignored`.
  - Repeat machine: `ready -RECORD-> recording -RECORDED-> scoring -SCORED-> saving -RESULT (not passed)-> ready with one attempt that keeps its wav`; `RESULT with passed -> passed, and RECORD is then ignored`; `recording -TOO_SHORT-> ready with notice too-short and no attempt added`; `FAILED in scoring -> error stage scoring; RETRY -> scoring with the same wav and attemptId`; `FAILED in saving -> error stage saving keeps speech; RETRY -> saving with the same speech`; `BLOCKED from scoring -> blocked, attempts kept, RETRY ignored`.
- [x] **Step 2:** Run `npm test -- engine`. Expected: FAIL (modules missing).
- [x] **Step 3:** Implement the four modules.
- [x] **Step 4:** Run `npm test -- engine`. Expected: PASS.
- [x] **Step 5:** Run `npm run lint && npm run typecheck && npm test && npm run e2e`. Expected: all PASS.
- [x] **Step 6: Commit** `feat: add interview engine (topic plan, repeat rule, drill and repeat machines)`.
- [x] **Step 7: Review gate.**

### Task 4: Practice client interface and mock practice client

**Files:**
- Create: `src/audio/pcm.ts` (the `PcmSink` type only), `src/client/practice-client.ts`, `src/client/mock/mock-store.ts`, `src/client/mock/mock-practice-client.ts`, `src/client/mock/mock-results.ts`, `src/client/mock/mock-scenario.ts`
- Test: `tests/unit/client/mock-practice-client.test.ts`, `tests/unit/client/mock-store.test.ts`

**Interfaces:**
- Consumes: Task 2 types, `isRepeatPassed` (Task 3). Declares `type PcmSink = { write(frame: Int16Array): void }` in `src/audio/pcm.ts` (Task 7 adds the helpers).
- Produces:
  - `interface PlayableAudio { play(): Promise<void>; stop(): void }`
  - `type ScoringMode = { kind: "unscripted" } | { kind: "scripted"; referenceText: string }`
  - `interface ScoringSession extends PcmSink { stop(): Promise<ScoredSpeech>; cancel(): void }`. `stop()` rejects with a plain `Error` after a timeout (config) instead of hanging, so the UI offers Retry through `scoreRecording` (spike item 1: two unscripted runs took over 15 s or never ended).
  - `type RepeatTarget = { text: string; source: { kind: "attempt"; attemptId: string } | { kind: "report"; sessionId: string; index: number } }`
  - `type Page<T> = { items: T[]; nextCursor: string | null }`
  - `QuestionStat { bestAccuracy: number | null; attempts: number }`; `AttemptSummary { attemptId: string; questionVersion: number; createdAt: string; accuracy: number; verdict: Feedback["content"]["verdict"] | null }`; `MockReportSummary { sessionId: string; startedAt: string; durationSec: number; status: MockReport["status"] }`
  - `ProgressPoint { date: string /* YYYY-MM-DD */; accuracy: number; fluency: number; prosody: number | null; contentStrongShare: number /* 0-1: share of that day's answers with verdict "strong" */ }`
  - `class LimitReachedError extends Error { reason: BlockReason; resetsAt: string | null }`. Thrown when a paid call is refused for a limit at request time, by `speak`, `beginScoring`, `scoreRecording`, `submitTurn` and `startMockCall`. Every other failure is a plain `Error` (shown with Retry).
  - `interface PracticeClient {`
    - `getLimits(): Promise<Limits>`
    - `startSession(i: { mode: "drill" | "topic"; persona: Persona; topicId?: string }): Promise<{ sessionId: string }>` (`/api/sessions`; groups turns in a `PracticeSession`; mock sessions are created by `startMockCall`)
    - `speak(req: SpeakRequest, persona: Persona): Promise<PlayableAudio>`
    - `beginScoring(i: { mode: ScoringMode }): Promise<ScoringSession>` (uses one scoring token, one unit of `limits.drill.scoringLeftToday`)
    - `scoreRecording(i: { wav: Blob; mode: ScoringMode }): Promise<ScoredSpeech>` (scoring Retry path; uses one unit; the WAV is scored and discarded, never stored)
    - `submitTurn(i: { sessionId: string; attemptId: string; questionId: string; questionVersion: number; transcript: string; score: PronunciationScore }): Promise<Feedback>` (`/api/turns`; idempotent by `attemptId`; the persona comes from the session)
    - `submitRepeat(i: { sessionId: string; attemptId: string; target: RepeatTarget; transcript: string; score: PronunciationScore }): Promise<RepeatResult>` (`/api/repeats`; no feedback model; `passed` from `isRepeatPassed`; repeats use scripted single-shot scoring)
    - `startMockCall(c: MockCallConfig, h: MockCallHandlers): Promise<MockCall>` (Task 12)
    - `submitMockTranscript(i: { sessionId: string; transcript: MockTranscript }): Promise<void>` (Task 12; idempotent by `sessionId`; starts the report)
    - `getMockReport(sessionId: string): Promise<MockReport | null>` (`null` = no such report for this user); `retryMockReport(sessionId: string): Promise<void>` (Task 13)
    - `listReports(i?: { cursor?: string }): Promise<Page<MockReportSummary>>`
    - `getProgress(i: { from: string; to: string }): Promise<ProgressPoint[]>`
    - `getQuestionStats(setId: string): Promise<Record<string, QuestionStat>>`
    - `listAttempts(questionId: string, i?: { cursor?: string }): Promise<Page<AttemptSummary>>` `}`
  - `MockCallConfig { setId: string; partIds: string[]; minutes: number; persona: Persona; tier: LiveTier }` (the real server rebuilds the plan from these ids and checks `minutes` and `tier` against limits)
  - `type MockCallStatus = "connecting" | "interviewer-speaking" | "listening"`; `type MockEndReason = "time-up" | "server-ended" | "user-ended" | "error"`; `type MockCaption = { itemId: string; speaker: "interviewer" | "candidate"; text: string; final: boolean }`
  - `MockCallHandlers { onStatus(s: MockCallStatus): void; onEnded(e: { reason: MockEndReason }): void /* exactly once */; onCaption(c: MockCaption): void; onUserSpeaking(speaking: boolean): void; onError(e: { kind: "microphone-denied" | "connection-failed" | "provider-error"; message: string }): void }`
  - `MockCall { sessionId: string; endsAt: string /* ISO, from the server */; mute(m: boolean): void; end(): Promise<void>; transcript(): MockTranscript }`. The server ends every call (decision 0009, REST hangup): at `endsAt` it hangs up and the client gets `onEnded({ reason: "time-up" })`; `end()` asks the server to hang up, resolves when it confirms, then `onEnded({ reason: "user-ended" })` follows. The call owns microphone capture (PCM to the live Azure scoring stream), remote audio playback and, from Phase 4 and for Mariya only, the compressed recording (Opus via `MediaRecorder` on the same stream, uploaded by the call implementation, never by the UI). `transcript()` returns the final captions and the live utterance scores collected so far.
  - Real call (Phase 4, GPT-Live-1.1, spike items 2 and 3) behind the same types: the provider sends only timestamped transcript deltas, no speech events and no `session.closed` after a server hangup. So the call groups deltas into speaker runs, gives each run an `itemId` and marks it `final` when the other speaker starts or the call ends; `onStatus` comes from interviewer transcript deltas and remote audio; `onUserSpeaking` comes from the local microphone level; the call ends when the data channel closes, with reason `user-ended` if `end()` was called, `time-up` at or after `endsAt`, otherwise `server-ended`.
  - `type MockScenario = "default" | "visitor" | "daily-quota" | "spend-cap" | "demo-budget" | "mock-quota" | "blocked-mid-turn" | "fail-speak" | "fail-scoring" | "fail-feedback" | "fail-transcript" | "call-server-ended" | "call-error" | "report-failed" | "report-no-transcript"`; `readMockScenario(): MockScenario` (localStorage key `ik:mock-scenario`; `"default"` when missing or unknown; lets Playwright set states with `addInitScript`)
  - `StoredAttempt { attemptId: string; sessionId: string; questionId: string; questionVersion: number; createdAt: string; kind: "answer" | "sentence-repeat"; speech: ScoredSpeech; feedback: Feedback | null }` (no audio, O2)
  - `createMockStore(): MockStore` with `addAttempt(a: StoredAttempt): void`, `attemptsFor(questionId: string): StoredAttempt[]`, `hasAttempts(questionId: string): boolean`, `reports: Map<string, MockReport>` (seeded: attempts for 3 demo questions, 2 reports of which one is `pending`). One store is shared by the mock practice and bank clients (Task 5).
  - `createMockPracticeClient(opts?: { delayMs?: number; scenario?: MockScenario; store?: MockStore; pageSize?: number; reportPendingPolls?: number; transcriptGraceMs?: number }): PracticeClient`

Mock behavior (this task):
- `speak`: `play()` resolves after `delayMs` on a timer, so tests and headless Chromium never wait on `speechSynthesis`. Only when localStorage `ik:mock-voice` is set does it also speak the looked-up text (demo prompt, stored feedback summary, repeat target, report sentence, sample line) through `speechSynthesis`, for manual demos. `fail-speak` rejects.
- `startSession` returns `crypto.randomUUID()`.
- `beginScoring` counts written frames; `stop` returns deterministic results from `mock-results.ts` (score grows with duration; unscripted has `completeness: null`; scripted scores for the same target text climb by attempt: 70, 80, then 88 with no blocking word errors). Each `beginScoring` and `scoreRecording` uses one unit of `limits.drill.scoringLeftToday` (visitor scenario starts at 6, a mock value; the real number is config, spec section 11); at 0 it throws `LimitReachedError("daily-quota")`.
- `submitTurn` returns deterministic feedback, the same feedback for a repeated `attemptId`, and appends a `StoredAttempt` to the store. `blocked-mid-turn` throws `LimitReachedError("daily-quota")`.
- `submitRepeat` sets `passed = isRepeatPassed(score)` and appends a `sentence-repeat` attempt.
- `getLimits` returns owner limits (no daily limits, all minutes and tiers), or per scenario: `visitor` (`drill.scoringLeftToday: 6`, `mock.minutes: [3]`, `mock.tiers: ["standard"]`), `daily-quota` (drill and mock blocked, reset time set), `spend-cap`, `demo-budget`, `mock-quota` (drill open, mock blocked with `minutes: []`).
- `listReports`, `getProgress`, `getQuestionStats` and `listAttempts` read the store; lists page by `pageSize` (default 10) with an opaque `nextCursor`.
- `startMockCall`, `submitMockTranscript`, `getMockReport` and `retryMockReport` throw `new Error("Not implemented until Task 12")` (Task 13 for the last two) so the interface type-checks.

- [x] **Step 1: Write failing tests:** `startSession returns a session id`; `beginScoring then stop resolves a ScoredSpeech that parses`; `unscripted scoring returns completeness null`; `submitTurn resolves Feedback that parses`; `submitTurn twice with the same attemptId returns the same feedback`; `fail-scoring rejects stop but scoreRecording succeeds`; `fail-feedback rejects only the first submitTurn`; `submitRepeat passes on the third attempt, and passed equals isRepeatPassed of its score`; `getLimits in daily-quota blocks drill and mock with a reset time`; `getLimits in visitor offers only 3 minutes and standard`; `getLimits in mock-quota blocks mock but not drill and offers no minutes`; `visitor drill.scoringLeftToday drops by one for an answer and by one for a repeat attempt`; `beginScoring with no scoring left throws LimitReachedError with reason daily-quota`; `blocked-mid-turn submitTurn throws LimitReachedError`; `speak play resolves without speechSynthesis` (fake timers, `speechSynthesis` undefined); `speak resolves for every SpeakRequest kind`; `getQuestionStats reflects a submitted turn`; `listAttempts pages with nextCursor`; `listReports pages`; `the seeded store has one pending report`.
- [x] **Step 2:** Run `npm test -- client`. Expected: FAIL (modules missing).
- [x] **Step 3:** Implement the interface, `LimitReachedError`, the store, results, scenario reader and mock client.
- [x] **Step 4:** Run `npm test -- client`. Expected: PASS.
- [x] **Step 5:** Run `npm run lint && npm run typecheck && npm test && npm run e2e`. Expected: all PASS.
- [x] **Step 6: Commit** `feat: add practice client interface and mock practice client`.
- [x] **Step 7: Review gate.**

### Task 5: Bank and settings clients, YAML format and client providers

**Files:**
- Create: `src/client/question-bank-client.ts`, `src/client/settings-client.ts`, `src/client/clients-context.tsx`, `src/client/mock/MockClientsProvider.tsx`, `src/client/mock/mock-question-bank-client.ts`, `src/client/mock/local-settings-client.ts`, `src/domain/question-set-file.ts`
- Modify: `src/app/layout.tsx`
- Test: `tests/unit/client/mock-question-bank-client.test.ts`, `tests/unit/client/local-settings-client.test.ts`, `tests/unit/client/MockClientsProvider.test.tsx`, `tests/unit/domain/question-set-file.test.ts`

**Interfaces:**
- Consumes: Task 2 types and `QuestionSetFileSchema`, `DEFAULT_SETTINGS`; Task 4 `PracticeClient`, `createMockPracticeClient`, `createMockStore`, `readMockScenario`.
- Produces:
  - `interface QuestionBankClient { listSets(): Promise<QuestionSet[]>; getSet(id: string): Promise<QuestionSet>; savePart(setId: string, p: { id?: string; title: string }): Promise<Part>; saveTopic(partId: string, t: { id?: string; title: string }): Promise<Topic>; saveQuestion(topicId: string, q: QuestionInput): Promise<Question>; archiveItem(kind: "part"|"topic"|"question", id: string): Promise<void>; deleteItem(kind: "part"|"topic"|"question", id: string): Promise<void>; reorder(kind: "part"|"topic"|"question", parentId: string, orderedIds: string[]): Promise<void>; importYaml(setId: string, text: string): Promise<QuestionSet>; exportYaml(setId: string): Promise<string> }`; `QuestionInput { id?: string; key?: string; prompt: string; referenceAnswer: string; keyPoints: string[]; kind: Question["kind"] }` (a new question without `key` gets a generated one)
  - `class HasHistoryError extends Error { kind: "part" | "topic" | "question"; id: string }` (thrown by `deleteItem` when the item or anything under it has attempts; the UI offers Archive instead)
  - `interface SettingsClient { get(): Promise<UserSettings>; save(s: UserSettings): Promise<void> }` (`get` returns `DEFAULT_SETTINGS` when nothing is stored)
  - In `src/domain/question-set-file.ts`: `toQuestionSetFile(set: QuestionSet): QuestionSetFile` (drops archived items, ids and versions); `stringifyQuestionSetFile(f: QuestionSetFile): string`; `parseQuestionSetYaml(text: string): QuestionSetFile` (YAML parse, then `QuestionSetFileSchema.parse`; throws a readable error with the path of the first issue). Phase 2's import script reuses these.
  - `ClientsProvider({ practice, bank, settings, children })`, `useClients(): { practice: PracticeClient; bank: QuestionBankClient; settings: SettingsClient }` (throws a clear error outside the provider)
  - `MockClientsProvider({ children })` (`"use client"`): creates one `createMockStore()` and the three mock clients once with `useState(() => ...)`, reading `readMockScenario()` inside that initializer (client only; never on the server), and renders `ClientsProvider`. `layout.tsx` stays a Server Component and renders `<MockClientsProvider>`; client objects never cross the server/client boundary as props.
  - `createMockQuestionBankClient(opts?: { seed?: QuestionSet[]; store?: MockStore }): QuestionBankClient`; `createLocalSettingsClient(storage?: Storage): SettingsClient`

Mock behavior (this task): question bank data stays in memory; `saveQuestion` on an existing id bumps `version`; `deleteItem` throws `HasHistoryError` when `store.hasAttempts` is true for the question or any question under the part or topic; `importYaml` matches questions by `key` (an existing key updates prompt, answer, key points and kind and bumps the version; a new key adds a question; questions missing from the file are archived, never deleted); `exportYaml` uses `toQuestionSetFile` and `stringifyQuestionSetFile`.

- [x] **Step 1:** Run `npm install yaml`.
- [x] **Step 2: Write failing tests:** `toQuestionSetFile of the demo set parses with QuestionSetFileSchema`; `parseQuestionSetYaml reports the path of an invalid field`; `saveQuestion on an existing question bumps version`; `deleteItem question with history throws HasHistoryError`; `deleteItem topic containing a question with history throws HasHistoryError`; `exportYaml then importYaml round-trips the set`; `importYaml with a changed prompt keeps the question id and bumps its version`; `reorder sets positions to the given order`; `local settings get with empty storage returns DEFAULT_SETTINGS`; `local settings save then get returns the same settings`; `MockClientsProvider gives useClients the mock clients`; `useClients outside the provider throws`.
- [x] **Step 3:** Run `npm test -- client question-set-file`. Expected: FAIL.
- [x] **Step 4:** Implement the interfaces, mocks, YAML helpers and providers. Render `<MockClientsProvider>` in `src/app/layout.tsx`.
- [x] **Step 5:** Run `npm test -- client question-set-file`. Expected: PASS.
- [x] **Step 6:** Run `npm run lint && npm run typecheck && npm test && npm run e2e`. Expected: all PASS (the smoke e2e proves the provider renders without a server error).
- [x] **Step 7: Commit** `feat: add bank and settings clients, YAML file format and mock client providers`.
- [x] **Step 8: Review gate.**

### Task 6: App shell, persona picker, question tree and error pages

**Files:**
- Create: `src/features/shell/AppShell.tsx`, `Header.tsx`, `ModeTabs.tsx`, `PersonaPicker.tsx`, `PracticeView.tsx`; `src/features/tree/QuestionTree.tsx`, `TreeSearch.tsx`, `filter-tree.ts`, `pick-set.ts`; `src/features/settings/use-settings.ts`; `src/app/error.tsx`, `src/app/not-found.tsx`; `tests/e2e/axe.ts`
- Modify: `src/app/layout.tsx`, `src/app/practice/page.tsx`
- Test: `tests/unit/tree/filter-tree.test.ts`, `tests/unit/tree/pick-set.test.ts`, `tests/unit/tree/QuestionTree.test.tsx`, `tests/unit/tree/TreeSearch.test.tsx`, `tests/unit/shell/PersonaPicker.test.tsx`, `tests/unit/shell/ErrorPage.test.tsx`, `tests/unit/settings/use-settings.test.tsx`, `tests/e2e/shell.spec.ts`

**Interfaces:**
- Consumes: `useClients().bank.listSets()`, `useClients().practice.getQuestionStats()`, `useClients().settings`, `DEFAULT_SETTINGS`, `VOICES`, Task 2 types.
- Produces:
  - `filterTree(set: QuestionSet, query: string): QuestionSet` (case-insensitive match on part, topic or question prompt; keeps ancestors of matches; hides archived)
  - `pickSet(sets: QuestionSet[], setId?: string): QuestionSet | null` (the set named in the URL, else the first editable set, else the first set)
  - `QuestionTree({ set, selectedId, stats, onSelect }: { set: QuestionSet; selectedId?: string; stats: Record<string, QuestionStat>; onSelect(sel: { kind: "part"|"topic"|"question"; id: string }): void })` using `role="tree"`/`treeitem`, arrow-key navigation, expand/collapse
  - `TreeSearch({ value, onChange }: { value: string; onChange(q: string): void })` (labeled search input above the tree)
  - `useSettings(): { settings: UserSettings | null /* null while loading */; update(patch: Partial<UserSettings>): Promise<void> }` (client-only, reads through `SettingsClient`, which returns `DEFAULT_SETTINGS` when empty; no hydration mismatch)
  - `PersonaPicker()` (voice select from `VOICES` and temperament radio group; writes through `useSettings`). It is the only persona control: the header shows it, and `SettingsForm` (Task 14) reuses it.
  - `ModeTabs({ mode }: { mode: "drill" | "topic" | "mock" })`: Drill and Topic set `mode` in the practice URL; Mock links to `/mock`.
  - `AppShell({ children })`: sidebar (set tree, then links Practice, Progress, Reports (`/progress#reports`; the spec's Reports page lives on the progress page), Settings, Question bank (`/bank`)), header with `ModeTabs` and `PersonaPicker`, main slot; shadcn `Sheet` drawer under `md`; skip link to main content.
  - `PracticeView({ mode, setId, questionId, topicId, shuffle }: { mode: "drill" | "topic"; setId?: string; questionId?: string; topicId?: string; shuffle: boolean })` (`"use client"`; the async `practice/page.tsx` awaits `searchParams` and renders it)
  - `src/app/error.tsx` (`"use client"`; "Something went wrong." with a Try again button calling `reset`); `src/app/not-found.tsx` ("Page not found." with a link to Practice)
  - `expectNoAxeViolations(page: Page): Promise<void>` in `tests/e2e/axe.ts`
  - Selection lives in the URL: `/practice?mode=drill&q=<questionId>` or `/practice?mode=topic&t=<topicId>[&shuffle=1]`, plus `&set=<setId>` when it is not the default set

- [ ] **Step 1: Write failing tests:** `filterTree keeps ancestors of a matching question`; `filterTree hides archived questions`; `pickSet prefers the URL set, then the first editable, then the first`; `QuestionTree moves focus with ArrowDown and expands with ArrowRight`; `QuestionTree shows best accuracy as text`; `selecting a question calls onSelect with its id`; `TreeSearch typing a word filters the tree to matching questions and their ancestors` (render with `QuestionTree` and `filterTree`); `PersonaPicker changing temperament saves it through SettingsClient`; `useSettings returns null, then the stored settings`; `useSettings with empty storage returns DEFAULT_SETTINGS`; `error page shows the message and Try again calls reset`; e2e `selecting a question updates the URL`; e2e mobile `sidebar opens from the menu button as a drawer`; e2e `Mock tab navigates to /mock`; e2e `an unknown route shows the not-found page with a link to Practice`; e2e `practice page has no axe violations`.
- [ ] **Step 2:** Run `npm test -- tree shell settings` and `npx playwright test shell`. Expected: FAIL.
- [ ] **Step 3:** Implement the shell, tree, search, set picker, settings hook, persona picker, error and not-found pages, and the axe helper.
- [ ] **Step 4:** Run `npm test -- tree shell settings` and `npx playwright test shell`. Expected: PASS.
- [ ] **Step 5:** Run `npm run lint && npm run typecheck && npm test && npm run e2e`. Expected: all PASS.
- [ ] **Step 6: Commit** `feat: add app shell, persona picker, question tree and error pages`.
- [ ] **Step 7: Review gate.**

### Task 7: Audio capture (raw PCM) and push-to-talk

**Files:**
- Create: `public/worklets/pcm-capture.js`, `src/audio/use-audio-capture.ts`, `src/audio/use-push-to-talk.ts`, `src/features/drill/TalkButton.tsx`
- Modify: `src/audio/pcm.ts` (add the helpers)
- Test: `tests/unit/audio/pcm.test.ts`, `tests/unit/audio/use-audio-capture.test.ts`, `tests/unit/drill/TalkButton.test.tsx`

**Interfaces:**
- Consumes: `PcmSink` (Task 4).
- Produces:
  - Pure helpers in `pcm.ts`: `downsampleTo16k(input: Float32Array, inputRate: number): Int16Array`; `rmsLevel(frame: Int16Array): number /* 0-1 */`; `isNearSilent(peakLevel: number, threshold?: number): boolean`; `encodeWav(frames: Int16Array[], sampleRate = 16000): Blob`
  - `type CaptureState = "idle" | "requesting" | "recording" | "denied" | "no-microphone" | "unsupported"`
  - `type CaptureResult = { kind: "ok"; wav: Blob; durationSec: number } | { kind: "too-short" }`
  - `type AudioCapture = { state: CaptureState; level: number; elapsed: number; start(sinks: PcmSink[]): Promise<void>; stop(): Promise<CaptureResult> }`
  - `useAudioCapture(opts: { maxSeconds: number; minSeconds?: number /* default 0.5 */; onAutoStop?(r: CaptureResult): void }): AudioCapture` (one `getUserMedia` stream with `echoCancellation`, `noiseSuppression` and `autoGainControl` on, as confirmed by the spike: same accuracy, much higher SNR; AudioWorklet module `/worklets/pcm-capture.js`; every 16 kHz frame goes to each sink, the level meter and the local WAV buffer; at `maxSeconds` it stops by itself and calls `onAutoStop`; too short or near silent yields `{ kind: "too-short" }`; releases the microphone tracks and closes the `AudioContext` on stop). The WAV stays in memory; this hook never uploads it.
  - `usePushToTalk({ onStart, onEnd, enabled }: { onStart(): void; onEnd(): void; enabled: boolean }): { buttonProps }` (pointer down/up/cancel and Space keydown/keyup when focus is not in a text field)
  - `TalkButton({ state, level, elapsed, maxSeconds, onStart, onEnd, disabled }: { state: CaptureState; level: number; elapsed: number; maxSeconds: number; onStart(): void; onEnd(): void; disabled: boolean })` with label "Hold to answer", level ring respecting reduced motion, and `aria-live` text for state

- [ ] **Step 1: Write failing tests.** Pure: `downsampleTo16k turns 48 kHz frames into a third as many Int16 samples`; `downsampleTo16k handles 44.1 kHz input` (length `round(n * 16000 / 44100)`, values interpolated, no out-of-range index); `downsampleTo16k clamps samples outside -1..1`; `rmsLevel is 0 for silence and 1 for a full-scale square wave`; `encodeWav writes a RIFF header for 16 kHz mono 16-bit`. Hook (stub `getUserMedia`, `AudioContext.audioWorklet.addModule` and an `AudioWorkletNode` that posts frames): `start then stop resolves an ok result with a WAV Blob and duration`; `every sink receives every frame in order`; `stop before 0.5 s resolves too-short`; `a near-silent capture resolves too-short`; `NotAllowedError sets state denied`; `NotFoundError sets state no-microphone`; `no AudioWorklet support sets state unsupported`; `auto-stops at maxSeconds and calls onAutoStop with the ok result` (fake timers); `stop releases the microphone tracks`. Component: `TalkButton shows the denied message with how to allow the microphone`; `TalkButton shows the no-microphone message`; `Space press and release calls onStart and onEnd`.
- [ ] **Step 2:** Run `npm test -- audio TalkButton`. Expected: FAIL.
- [ ] **Step 3:** Implement. The worklet stays minimal (posts Float32 frames and the sample rate); all math is in `pcm.ts`.
- [ ] **Step 4:** Run `npm test -- audio TalkButton`. Expected: PASS.
- [ ] **Step 5:** Run `npm run lint && npm run typecheck && npm test && npm run e2e`. Expected: all PASS.
- [ ] **Step 6: Commit** `feat: add PCM audio capture and push-to-talk button`.
- [ ] **Step 7: Review gate.**

### Task 8: Drill screen and turn hook

**Files:**
- Create: `src/features/drill/InterviewerPanel.tsx`, `Transcript.tsx`, `FeedbackCards.tsx`, `AnswerPlayback.tsx`, `DrillActions.tsx`, `DrillScreen.tsx`, `use-drill-turn.ts`; `src/features/session/use-session-starter.ts`
- Modify: `src/features/shell/PracticeView.tsx`
- Test: `tests/unit/drill/Transcript.test.tsx`, `tests/unit/drill/FeedbackCards.test.tsx`, `tests/unit/drill/AnswerPlayback.test.tsx`, `tests/unit/drill/DrillScreen.test.tsx`, `tests/unit/session/use-session-starter.test.tsx`, `tests/e2e/drill.spec.ts`

**Interfaces:**
- Consumes: `drillReducer` (Task 3), `PracticeClient.startSession/speak/beginScoring/scoreRecording/submitTurn` (Task 4), `useSettings` (Task 6), `useAudioCapture`/`AudioCapture`/`TalkButton` (Task 7).
- Produces:
  - `useSessionStarter(i: { mode: "drill" | "topic"; topicId?: string }): () => Promise<string>` (the returned function calls `startSession` with the current persona on its first call and returns the same `sessionId` afterwards; it is called from the Hold handler, never from an effect)
  - `useDrillTurn(i: { question: Question; getSessionId: () => Promise<string>; maxSeconds: number; onResult?(r: AnswerResult): void }): { state: DrillState; capture: AudioCapture; ask(): void; start(): void; stop(): void; retry(): void; again(): void }`. Flow: `ask` dispatches `ASK`, plays `speak({ kind: "question", questionId })`, then `ASKED` (or `SPEAK_FAILED`). `start` (Hold) awaits `getSessionId()`, dispatches `RECORD` with `crypto.randomUUID()`, opens `beginScoring({ mode: { kind: "unscripted" } })` and starts capture with the session as a sink. `stop` (release, or `onAutoStop` at `maxSeconds`) awaits `capture.stop()`: `too-short` cancels the scoring session and dispatches `TOO_SHORT`; `ok` dispatches `RECORDED`, then `session.stop()` -> `SCORED` -> `submitTurn({ sessionId, attemptId, questionId, questionVersion, transcript, score })` -> `FEEDBACK` -> `onResult` -> `speak({ kind: "feedback", attemptId })`. `retry` calls `scoreRecording({ wav, mode })` then `submitTurn` for a scoring error, or `submitTurn` with the stored transcript, score and the same `attemptId` for a feedback error.
  - `scoreBand(accuracy: number): "good"|"fair"|"poor"` (>= 85 good, >= 60 fair, else poor), exported from `Transcript.tsx`
  - `Transcript({ score }: { score: PronunciationScore })` renders words with band colors plus a text label for screen readers (color is never the only signal); break and monotone errors are labeled too
  - `FeedbackCards({ feedback, score }: { feedback: Feedback; score: PronunciationScore })` four sections: Content, Pronunciation (completeness and prosody shown only when not null), Grammar, Delivery
  - `AnswerPlayback({ wav }: { wav: Blob })` ("Play my answer"; object URL created from the in-memory WAV and revoked on unmount; note "Not saved. Available until you leave this page." O2)
  - `DrillActions({ canRepeat, onRepeat, onAgain, onNext }: { canRepeat: boolean; onRepeat(): void; onAgain(): void; onNext?(): void })` (Repeat sentence shown only when `canRepeat`; wired in Task 10; Next shown only when `onNext` is given)
  - `InterviewerPanel({ state, question, hideText })`: status text per state (Speaking, Your turn, Listening, Scoring, Thinking, Feedback) announced via `aria-live="polite"`; the question text is always shown after `SPEAK_FAILED`
  - `DrillScreen({ question, getSessionId, onResult, onNext }: { question: Question; getSessionId: () => Promise<string>; onResult?(r: AnswerResult): void; onNext?(): void })`, always rendered with `key={question.id}`. `maxSeconds` comes from `settings.answerLimitSec`. It asks the question on mount (cached question audio; cleanup stops playback, so StrictMode's double effect never plays twice at once). In drill mode `PracticeView` passes `useSessionStarter({ mode: "drill" })` and an `onNext` that selects the next question of the same topic in the URL.

- [ ] **Step 1: Write failing tests:** `scoreBand(85) is good, (84) fair, (59) poor`; `Transcript marks a mispronounced word with accessible text`; `FeedbackCards hides completeness when it is null`; `AnswerPlayback creates an object URL and revokes it on unmount`; `useSessionStarter calls startSession once for two calls`. DrillScreen with the mock client (fake capture via a stubbed `useAudioCapture` module where needed):
  - `asks the question, records, shows four feedback cards`
  - `feedback is spoken by reference: speak is called with { kind: "feedback", attemptId }`
  - `onResult fires once per feedback`
  - `release under 0.5 s shows "I didn't catch that, try again" and calls neither scoring stop nor submitTurn` (RF2)
  - `holding past answerLimitSec stops capture and shows feedback without release` (fake timers, RF4)
  - `fail-scoring shows an error with Retry; Retry rescores the same WAV without a new recording, and submitTurn is called exactly once` (RF3)
  - `fail-feedback shows an error with Retry, and Retry resends the same attemptId`
  - `fail-speak shows the question text and Hold to answer` (RF8)
  - `hide question text setting hides the prompt but keeps a Show text button`
  - `Answer again returns to Your turn, and Next calls onNext`
  - `Play my answer is offered after feedback, and no client method other than scoreRecording ever receives a Blob` (spy on every `PracticeClient` method)
  - e2e `drill loop: select question, hold Space, release, see feedback`; e2e `drill page after feedback has no axe violations`.
- [ ] **Step 2:** Run `npm test -- drill session` and `npx playwright test drill`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test -- drill session` and `npx playwright test drill`. Expected: PASS.
- [ ] **Step 5:** Run `npm run lint && npm run typecheck && npm test && npm run e2e`. Expected: all PASS.
- [ ] **Step 6: Commit** `feat: add drill screen with feedback and local answer replay`.
- [ ] **Step 7: Review gate.**

### Task 9: Limits banner, blocked states and privacy notice

**Files:**
- Create: `src/features/limits/LimitsBanner.tsx`, `use-limits.ts`; `src/features/privacy/PrivacyNotice.tsx`, `use-privacy-consent.ts`
- Modify: `src/features/drill/DrillScreen.tsx`, `use-drill-turn.ts`, `tests/e2e/drill.spec.ts`
- Test: `tests/unit/limits/LimitsBanner.test.tsx`, `tests/unit/privacy/PrivacyNotice.test.tsx`, `tests/unit/drill/DrillScreen.limits.test.tsx`, `tests/e2e/limits.spec.ts`

**Interfaces:**
- Consumes: `PracticeClient.getLimits`, `LimitReachedError` (Task 4), `useSettings` (Task 6), `useDrillTurn`/`DrillScreen` (Task 8).
- Produces:
  - `useLimits(): { limits: Limits | null; refresh(): Promise<void> }` (loads on mount; `getLimits` is free; refreshed after each feedback and after a `LimitReachedError`)
  - `LimitsBanner({ mode, limits }: { mode: "drill" | "mock"; limits: Limits })` for that mode's `blocked` and `resetsAt`: drill `daily-quota` "You've used today's practice answers. They reset at {time}."; mock `daily-quota` "You've used today's mock call. It resets at {time}."; `spend-cap` "This month's practice budget is used up."; `demo-budget` "Demo budget used up this month."; owner `spendWarning` "You've used 75% of this month's budget."; visitor with `drill.scoringLeftToday` not null: "{n} scored answers or repeats left today". Blocked messages use `role="alert"`, the others `role="status"`.
  - `PrivacyNotice({ role, open, onAccept, onCancel }: { role: Limits["role"]; open: boolean; onAccept(): void; onCancel(): void })`. Owner copy: answers are scored while you speak; drill and repeat recordings stay in this tab for replay and are never uploaded; mock call recordings are kept for 30 days, then deleted. Visitor copy: nothing you record is stored. Both: transcripts and scores are saved to your progress.
  - `usePrivacyConsent(): { accepted: boolean; open: boolean; ask(): void; accept(): Promise<void>; cancel(): void }` (reads and saves `privacyAcceptedAt` through `useSettings`; shared by `DrillScreen` and `MockSetup`)
  - `useDrillTurn` maps `LimitReachedError` from `speak`, `beginScoring`, `scoreRecording` or `submitTurn` to `BLOCKED` (capture stopped, scoring session cancelled, limits refreshed); any other error stays `FAILED` with Retry.
  - `DrillScreen`: when `limits.drill.blocked` is set up front, it shows `LimitsBanner`, disables Hold to answer, shows the question as text and calls neither `speak` nor `beginScoring`. The first Hold to answer with `privacyAcceptedAt === null` opens `PrivacyNotice` and starts nothing.

- [ ] **Step 1: Write failing tests:** LimitsBanner: `shows the right message for each blocked reason in drill and mock`; `shows the 75% warning for the owner`; `shows the visitor's scored answers left`. PrivacyNotice: `owner copy says drill recordings are never uploaded and mock recordings are kept 30 days`; `visitor copy says nothing recorded is stored`; `Accept saves privacyAcceptedAt`. DrillScreen: `daily-quota disables Hold to answer, shows the banner with the reset time, and never calls speak or beginScoring` (RF6); `blocked-mid-turn shows the blocked banner with no Retry, and submitTurn is not called again`; `a LimitReachedError from beginScoring stops recording and shows the blocked state`; `mock-quota leaves the drill usable`; `first Hold to answer opens the privacy notice and starts nothing; after accepting it does not open again`; e2e `limits: daily-quota scenario blocks the drill`; e2e `blocked-mid-turn shows the reason without Retry`; e2e (update) `drill loop accepts the privacy notice first`.
- [ ] **Step 2:** Run `npm test -- limits privacy drill` and `npx playwright test limits drill`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test -- limits privacy drill` and `npx playwright test limits drill`. Expected: PASS.
- [ ] **Step 5:** Run `npm run lint && npm run typecheck && npm test && npm run e2e`. Expected: all PASS.
- [ ] **Step 6: Commit** `feat: add limits banner, blocked states and privacy notice`.
- [ ] **Step 7: Review gate.**

### Task 10: Sentence repeat loop

**Files:**
- Create: `src/features/repeat/RepeatPanel.tsx`, `src/features/repeat/use-repeat-loop.ts`
- Modify: `src/features/drill/DrillScreen.tsx`, `DrillActions.tsx`
- Test: `tests/unit/repeat/use-repeat-loop.test.tsx`, `tests/unit/repeat/RepeatPanel.test.tsx`, `tests/unit/drill/DrillScreen.repeat.test.tsx`, `tests/e2e/repeat.spec.ts`

**Interfaces:**
- Consumes: `repeatReducer`, `initialRepeatState` (Task 3); `PracticeClient.beginScoring/scoreRecording/submitRepeat/speak`, `LimitReachedError`, `RepeatTarget` (Task 4); `useAudioCapture`, `TalkButton` (Task 7); `Transcript`, `AnswerPlayback` (Task 8); `LimitsBanner` (Task 9).
- Produces:
  - `useRepeatLoop(i: { target: RepeatTarget; sessionId: string }): { state: RepeatState; capture: AudioCapture; start(): void; stop(): void; retry(): void; listen(): void }`. Flow: `start` dispatches `RECORD` with `crypto.randomUUID()`, opens `beginScoring({ mode: { kind: "scripted", referenceText: target.text } })` (single-shot scoring, so capture is capped at `REPEAT_MAX_SECONDS = 20`) and starts capture. `stop`: `too-short` cancels the scoring session and dispatches `TOO_SHORT`; `ok` dispatches `RECORDED`, then `session.stop()` -> `SCORED` -> `submitRepeat({ sessionId, attemptId, target, transcript, score })` -> `RESULT`. `retry` rescores the same WAV with `scoreRecording` (scoring error) or resends `submitRepeat` with the same transcript, score and `attemptId` (saving error). `LimitReachedError` -> `BLOCKED`. `listen` speaks `{ kind: "repeat-target", attemptId }` for an attempt source or `{ kind: "report-sentence", sessionId, index }` for a report source. The same hook runs in `DrillScreen` and in `MockReportView` (Task 13).
  - `RepeatPanel({ target, sessionId, onClose }: { target: RepeatTarget; sessionId: string; onClose(): void })` (owns `useRepeatLoop`; shows the target sentence, Listen, Hold to repeat, the attempt list with accuracy, weak words via `Transcript` and an `AnswerPlayback` per attempt (in memory only, O2), "Well done" when the last `RepeatResult.passed` is true, the blocked banner or Retry, and Close. Closing unmounts the panel; there is no Stop event.)
  - In `DrillScreen`, the "Repeat sentence" action (shown only when `feedback.sentenceToRepeat` is not null) opens `RepeatPanel` over the `feedback` state with `{ text: sentenceToRepeat, source: { kind: "attempt", attemptId } }` and the drill's `sessionId`. The drill state does not change, so Close returns to the same feedback.

- [ ] **Step 1: Write failing tests:** `shows the target sentence and Listen speaks it by reference`; `repeat scoring uses scripted mode with the target text`; `three attempts with the mock client end with "Well done" on the third, as reported by RepeatResult.passed`; `repeat attempts call submitRepeat with the drill sessionId and never call submitTurn`; `release under 0.5 s shows "I didn't catch that, try again" and calls neither scoring stop nor submitRepeat` (RF2); `fail-scoring shows Retry; Retry rescores the same WAV and submitRepeat is called exactly once` (RF3); `a LimitReachedError shows the blocked banner with no Retry`; `each attempt can be replayed from memory`; DrillScreen: `Repeat sentence is hidden when sentenceToRepeat is null`; `Close returns to the same feedback cards`; e2e `repeat until passed`.
- [ ] **Step 2:** Run `npm test -- repeat drill` and `npx playwright test repeat`. Expected: FAIL.
- [ ] **Step 3:** Implement and wire the "Repeat sentence" action.
- [ ] **Step 4:** Run `npm test -- repeat drill` and `npx playwright test repeat`. Expected: PASS.
- [ ] **Step 5:** Run `npm run lint && npm run typecheck && npm test && npm run e2e`. Expected: all PASS.
- [ ] **Step 6: Commit** `feat: add sentence repeat loop`.
- [ ] **Step 7: Review gate.**

### Task 11: Topic mode

**Files:**
- Create: `src/features/topic/TopicScreen.tsx`, `TopicSummary.tsx`
- Modify: `src/features/shell/PracticeView.tsx`
- Test: `tests/unit/topic/TopicScreen.test.tsx`, `tests/e2e/topic.spec.ts`

**Interfaces:**
- Consumes: `buildTopicPlan` (Task 3), `useSessionStarter`, `DrillScreen` (Task 8).
- Produces:
  - `TopicScreen({ topic, shuffle, random }: { topic: Topic; shuffle: boolean; random?: () => number })`. `shuffle` comes from the URL (`&shuffle=1`, read by `practice/page.tsx` and passed through `PracticeView`). The plan is built once at mount (`useState` initializer), so edits during a run do not change it. One session per run: `useSessionStarter({ mode: "topic", topicId })`. Renders `<DrillScreen key={question.id} question getSessionId onResult onNext />`, progress "Question 2 of 6", Skip and End.
  - `TopicSummary({ plan, results }: { plan: Question[]; results: Record<string, AnswerResult> })` (each question with its content verdict and accuracy, or "Skipped")

- [ ] **Step 1: Write failing tests:** `walks through all non-archived questions in order`; `shuffle with a seeded random gives that order`; `Skip moves on without a result`; `summary lists each answered question with its verdict and accuracy, taken from onResult`; `all questions of a run share one session (startSession called once)`; e2e `topic run to summary`; e2e `topic with shuffle=1 in the URL runs every question once`; e2e `topic summary has no axe violations`.
- [ ] **Step 2:** Run `npm test -- topic` and `npx playwright test topic`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test -- topic` and `npx playwright test topic`. Expected: PASS.
- [ ] **Step 5:** Run `npm run lint && npm run typecheck && npm test && npm run e2e`. Expected: all PASS.
- [ ] **Step 6: Commit** `feat: add topic practice mode`.
- [ ] **Step 7: Review gate.**

### Task 12: Mock interview setup and call screen

**Files:**
- Create: `src/client/mock/mock-call.ts`; `src/features/mock/MockSetup.tsx`, `CallScreen.tsx`, `MockView.tsx`, `use-call-state.ts`; `src/app/mock/page.tsx`
- Modify: `src/client/mock/mock-practice-client.ts` (`startMockCall`, `submitMockTranscript`)
- Test: `tests/unit/client/mock-call.test.ts`, `tests/unit/mock/MockSetup.test.tsx`, `tests/unit/mock/CallScreen.test.tsx`, `tests/unit/mock/MockView.test.tsx`, `tests/e2e/mock.spec.ts`

**Interfaces:**
- Consumes: `PracticeClient.getLimits/startMockCall/submitMockTranscript`, `MockCall`, `MockCallHandlers`, `LimitReachedError` (Task 4); `plannedQuestionCount` (Task 3); `useSettings` (Task 6); `useLimits`, `LimitsBanner`, `PrivacyNotice`, `usePrivacyConsent` (Task 9).
- Produces:
  - `useCallState(): { handlers: MockCallHandlers; view: CallViewState }` with `CallViewState = { status: MockCallStatus; captions: MockCaption[] /* a delta is replaced by its final, by itemId */; userSpeaking: boolean; error: { kind: "microphone-denied" | "connection-failed" | "provider-error"; message: string } | null; ended: MockEndReason | null }`
  - `MockSetup({ sets, limits, onStart }: { sets: QuestionSet[]; limits: Limits; onStart(config: MockCallConfig): Promise<void> })` (parts, minutes from `limits.mock.minutes`, tiers from `limits.mock.tiers` with the settings tier as default when offered, persona from settings, planned question count from `plannedQuestionCount`; Start call is disabled while starting, when `limits.mock.blocked` is set or `limits.mock.minutes` is empty, with `LimitsBanner mode="mock"`; the first Start call with no `privacyAcceptedAt` opens `PrivacyNotice` and starts nothing)
  - `MockView()` (`"use client"`; phases `setup | call`). The Start call handler calls `practice.startMockCall(config, handlers)` exactly once (from the button handler, never from an effect) and passes the resulting `MockCall` to `CallScreen`. A `LimitReachedError` shows the blocked banner (no Retry) and refreshes limits. On `onEnded(sessionId)` it navigates to `/mock/report/<sessionId>`.
  - `CallScreen({ call, view, onEnded }: { call: MockCall; view: CallViewState; onEnded(sessionId: string): void })` (countdown to the server's `endsAt`, status, "You are speaking" indicator, captions toggle with the running transcript, Mute (pressed state, calls `call.mute`), End call (calls `call.end()`, shows "Ending..." until `onEnded` arrives). When `view.ended` is set, for any reason, it shows the reason ("Time's up." / "The interviewer ended the call." / "The call ended because of an error."; none for `user-ended`), posts `submitMockTranscript({ sessionId, transcript: call.transcript() })`, then calls `onEnded`. If the post fails: "We couldn't send your call results." with Retry (same transcript; idempotent). `onError` messages show with a next action (how to allow the microphone, Try again later).)

Mock behavior (this task), in `mock-call.ts`: `startMockCall` throws `LimitReachedError` in `daily-quota`, `spend-cap`, `demo-budget` and `mock-quota`; otherwise it returns a `MockCall` with a UUID `sessionId` and `endsAt = now + minutes`, plays a scripted sequence of statuses and captions (deltas, then finals) on timers, and calls `onEnded({ reason: "time-up" })` at `endsAt`. `call-server-ended` ends with `server-ended` after the first question; `call-error` calls `onError({ kind: "provider-error" })`, then `onEnded({ reason: "error" })`. `end()` resolves after `delayMs`, then `onEnded({ reason: "user-ended" })`. `onEnded` fires exactly once. `transcript()` returns the final captions and fake utterance scores. `submitMockTranscript` is idempotent by `sessionId`, marks the transcript as received in the store and creates the `pending` report; `fail-transcript` rejects the first call.

- [ ] **Step 1: Write failing tests.**
  - Mock call: `startMockCall reports endsAt and calls onEnded time-up at endsAt` (fake timers); `onEnded fires exactly once`; `end() resolves, then onEnded user-ended`; `call-server-ended ends with server-ended before endsAt`; `call-error calls onError, then onEnded error`; `startMockCall in mock-quota throws LimitReachedError`; `transcript() returns only final captions`; `submitMockTranscript twice keeps one report`.
  - Setup: `setup offers the minutes and tiers from limits, standard default`; `visitor limits offer only 3 minutes`; `blocked limits disable Start call and startMockCall is never called` (RF6); `no mock minutes left disables Start call with the reason` (`mock-quota`); `setup shows the planned question count`; `first Start call opens the privacy notice and starts nothing`.
  - MockView: `Start call calls startMockCall once, even on a double click`; `a LimitReachedError from startMockCall shows the blocked banner without Retry`.
  - CallScreen: `timer counts down to endsAt`; `shows interviewer captions and replaces a delta with its final text`; `Mute calls call.mute(true) and shows the pressed state`; `End call calls end(), then posts the transcript and calls onEnded`; `time-up posts the transcript and calls onEnded` (fake timers); `server-ended shows the reason, posts the transcript and calls onEnded` (RF7); `onEnded with reason error ends the call screen and opens the report` (RF7); `microphone-denied error shows how to allow the microphone`; `fail-transcript shows Retry; Retry posts the same transcript again, then calls onEnded`.
  - e2e `mock: setup, accept notice, short call ends with time-up and opens the report page`; e2e `call-server-ended scenario ends the call and opens the report`; e2e `mock setup page has no axe violations`.
- [ ] **Step 2:** Run `npm test -- mock` and `npx playwright test mock`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test -- mock` and `npx playwright test mock`. Expected: PASS.
- [ ] **Step 5:** Run `npm run lint && npm run typecheck && npm test && npm run e2e`. Expected: all PASS.
- [ ] **Step 6: Commit** `feat: add mock interview setup and call screen`.
- [ ] **Step 7: Review gate.**

### Task 13: Mock report page

**Files:**
- Create: `src/features/mock/MockReportView.tsx`, `MockReportScreen.tsx`, `use-report-polling.ts`; `src/app/mock/report/[id]/page.tsx`
- Modify: `src/client/mock/mock-practice-client.ts` (`getMockReport`, `retryMockReport`)
- Test: `tests/unit/client/mock-report.test.ts`, `tests/unit/mock/MockReportView.test.tsx`, `tests/unit/mock/use-report-polling.test.tsx`, `tests/e2e/mock-report.spec.ts`

**Interfaces:**
- Consumes: `PracticeClient.getMockReport/retryMockReport` (Task 4); `RepeatPanel` (Task 10); `Transcript` (Task 8).
- Produces:
  - `useReportPolling(sessionId: string, intervalMs = 3000): { report: MockReport | null | undefined /* undefined while loading, null when not found */; retry(): Promise<void> }` (stops polling when the report is not `pending`; `retry` calls `retryMockReport` and polls again)
  - `MockReportView({ report, onRetry }: { report: MockReport; onRetry(): void })`. Ready: overall, per-question verdicts, language corrections, delivery, pronunciation, and sentences to practice, each with "Practice" opening `RepeatPanel` with `{ text, source: { kind: "report", sessionId, index } }` and `sessionId = report.sessionId` (the same `useRepeatLoop` as the drill). Pending: "Preparing your report" (`role="status"`). Failed `generation-failed`: the message and Retry. Failed `no-transcript`: "We didn't receive your call results, so there is no report for this call." with a link to start a new mock interview and no Retry (a retry cannot help).
  - `MockReportScreen({ sessionId })` (`"use client"`; polling container; `null` shows "We couldn't find this report." with a link to Progress). `page.tsx` awaits `params` and renders it.

Mock behavior (this task): `getMockReport` resolves `null` for an unknown id. After the transcript arrives the report is `pending` for `reportPendingPolls` calls (default 2), then `ready`. With no transcript within `transcriptGraceMs` (default 10 000) after the call ended, it is `failed` with reason `no-transcript` (Review A R3). `report-failed`: `failed` with reason `generation-failed` until `retryMockReport`, then pending and ready. `report-no-transcript`: `failed` with reason `no-transcript` at once.

- [ ] **Step 1: Write failing tests:** mock client: `report is pending until submitMockTranscript, then pending twice, then ready`; `without a transcript the report is failed no-transcript after the grace period` (fake timers); `report-failed is failed generation-failed until retryMockReport`; `getMockReport of an unknown id resolves null`. Polling: `polling stops when the report is ready` (fake timers). View: `report page shows Preparing your report, then the report` (fake timers); `generation-failed shows Retry, and Retry polls again`; `no-transcript shows the message and no Retry`; `an unknown report id shows Report not found with a link to Progress`; `Practice on a sentence opens RepeatPanel, and Listen speaks report-sentence by reference`; `a report repeat calls submitRepeat with the report sessionId`; e2e `mock report: pending, then ready, practice a sentence until Well done`; e2e `report-failed scenario shows Retry and recovers`; e2e `report page has no axe violations while pending and when ready`.
- [ ] **Step 2:** Run `npm test -- mock-report MockReportView use-report-polling` and `npx playwright test mock-report`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test -- mock-report MockReportView use-report-polling` and `npx playwright test mock-report`. Expected: PASS.
- [ ] **Step 5:** Run `npm run lint && npm run typecheck && npm test && npm run e2e`. Expected: all PASS.
- [ ] **Step 6: Commit** `feat: add mock report page with polling, retry and sentence practice`.
- [ ] **Step 7: Review gate.**

### Task 14: Settings page

**Files:**
- Create: `src/features/settings/SettingsForm.tsx`, `src/app/settings/page.tsx`
- Test: `tests/unit/settings/SettingsForm.test.tsx`, `tests/e2e/settings.spec.ts`

**Interfaces:**
- Consumes: `useSettings`, `PersonaPicker` (Task 6), `DEFAULT_SETTINGS` (Task 2), `PracticeClient.speak`.
- Produces: `SettingsForm()`: reuses `PersonaPicker` for voice and temperament (no second persona control), adds a Preview button (speaks `{ kind: "sample", voiceId }`), a one-line description per temperament, default live tier, hide question text, and answer time limit 60/90/120/180 s. Defaults come from `DEFAULT_SETTINGS` through `SettingsClient`, not from the form. `DrillScreen` already reads `answerLimitSec` (Task 8).

- [ ] **Step 1: Write failing tests:** `changing temperament persists after remount`; `Preview speaks a sample request for the selected voice`; `with empty storage the form shows DEFAULT_SETTINGS (120 s, standard)`; `changing the time limit to 90 saves answerLimitSec 90`; e2e `settings page has no axe violations`.
- [ ] **Step 2:** Run `npm test -- SettingsForm` and `npx playwright test settings`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test -- SettingsForm` and `npx playwright test settings`. Expected: PASS.
- [ ] **Step 5:** Run `npm run lint && npm run typecheck && npm test && npm run e2e`. Expected: all PASS.
- [ ] **Step 6: Commit** `feat: add settings page`.
- [ ] **Step 7: Review gate.**

### Task 15: Progress and reports page

**Files:**
- Create: `src/features/progress/ProgressCharts.tsx`, `ReportsList.tsx`, `AttemptHistory.tsx`, `QuestionHistory.tsx`; `src/app/progress/page.tsx`
- Test: `tests/unit/progress/ProgressCharts.test.tsx`, `tests/unit/progress/ReportsList.test.tsx`, `tests/unit/progress/AttemptHistory.test.tsx`, `tests/unit/progress/QuestionHistory.test.tsx`, `tests/e2e/progress.spec.ts`

**Interfaces:**
- Consumes: `PracticeClient.getProgress/listReports/listAttempts/getQuestionStats`, `QuestionBankClient.getSet`, `pickSet` (Task 6).
- Produces:
  - `ProgressCharts({ points }: { points: ProgressPoint[] })` (Recharts line chart for accuracy, fluency and prosody, gaps where prosody is null, plus the share of strong answers shown as a percentage; a data table alternative for screen readers; empty state "No practice yet. Start with one question.")
  - `ReportsList()` (section `id="reports"`, heading "Reports"; paginated with "Load more", status label per report (Pending, Ready, Failed), links to `/mock/report/[id]`). This section is the spec's Reports page; the sidebar "Reports" link points here.
  - `AttemptHistory({ questionId }: { questionId: string })` (paginated list with question version, date, accuracy, verdict)
  - `QuestionHistory({ setId }: { setId: string })` (a labeled select of questions with at least one attempt, from `getQuestionStats`; the choice is kept in the URL as `?q=<id>` and shows `AttemptHistory` below it)
  - Page order: charts, Question history, Reports.

- [ ] **Step 1:** Run `npm install recharts`.
- [ ] **Step 2: Write failing tests:** `renders an accessible table with one row per point`; `shows the strong-answer share as a percentage`; `empty state shows when there are no points`; `reports list shows a Pending label and loads the next page`; `attempt history shows the question version of each attempt`; `question history lists only questions with attempts and shows the chosen one's history`; e2e `progress page lists reports and links to one`; e2e `sidebar Reports link scrolls to the reports section`; e2e `progress page has no axe violations`.
- [ ] **Step 3:** Run `npm test -- progress` and `npx playwright test progress`. Expected: FAIL.
- [ ] **Step 4:** Implement.
- [ ] **Step 5:** Run `npm test -- progress` and `npx playwright test progress`. Expected: PASS.
- [ ] **Step 6:** Run `npm run lint && npm run typecheck && npm test && npm run e2e`. Expected: all PASS.
- [ ] **Step 7: Commit** `feat: add progress, reports and question history`.
- [ ] **Step 8: Review gate.**

### Task 16: Question bank editor

**Files:**
- Create: `src/features/bank/BankEditor.tsx`, `PartEditor.tsx`, `QuestionForm.tsx`, `SortableList.tsx`, `download-text.ts`; `src/app/bank/page.tsx`
- Test: `tests/unit/bank/QuestionForm.test.tsx`, `tests/unit/bank/BankEditor.test.tsx`, `tests/e2e/bank.spec.ts`

**Interfaces:**
- Consumes: `QuestionBankClient`, `QuestionInput`, `HasHistoryError` (Task 5), `AttemptHistory` (Task 15). YAML parsing and serializing live in `src/domain/question-set-file.ts` (Task 5) and run inside the client; the editor only passes text.
- Produces:
  - `QuestionForm({ initial, onSave, onCancel }: { initial?: Question; onSave(q: QuestionInput): Promise<void>; onCancel(): void })` (prompt required, reference answer required, key points as a list, kind select; validated with a Zod schema derived from `QuestionSchema`; shows `AttemptHistory` for an existing question)
  - `BankEditor({ setId }: { setId: string })` (tree of parts and topics, add/rename/archive/delete part and topic, add/edit/archive question, drag-and-drop reorder with `@dnd-kit/core` + `@dnd-kit/sortable` and the keyboard sensor, Import YAML (file input; a parse error shows its message and path) and Export YAML (download); a `HasHistoryError` on Delete offers Archive instead; archived items listed under "Archived"; read-only with a note when `set.editable` is false)
  - `downloadText(filename: string, text: string): void` in `download-text.ts`

- [ ] **Step 1:** Run `npm install @dnd-kit/core @dnd-kit/sortable @dnd-kit/utilities` (stable line, checked 2026-12-04: core 6.3.1, sortable 10.0.0, utilities 3.2.2; the newer `@dnd-kit/react` is still 0.x, so it is not used).
- [ ] **Step 2: Write failing tests:** `QuestionForm blocks save without a prompt and shows the error`; `editing a question saves and shows the new version number`; `editing a question keeps its attempt history visible`; `Delete on a question, topic or part with history offers Archive instead`; `archived question disappears from the practice tree but stays in the editor under Archived`; `keyboard reorder moves a topic down`; `importing invalid YAML shows the error path and changes nothing`; `a non-editable set shows no edit controls`; e2e `add a topic and a question, then find it in the practice tree`; e2e `export then import YAML keeps the set`; e2e `bank page has no axe violations`.
- [ ] **Step 3:** Run `npm test -- bank` and `npx playwright test bank`. Expected: FAIL.
- [ ] **Step 4:** Implement.
- [ ] **Step 5:** Run `npm test -- bank` and `npx playwright test bank`. Expected: PASS.
- [ ] **Step 6:** Run `npm run lint && npm run typecheck && npm test && npm run e2e`. Expected: all PASS.
- [ ] **Step 7: Commit** `feat: add question bank editor with YAML import and export`.
- [ ] **Step 8: Review gate.**

### Task 17: Keyboard, reduced-motion and state accessibility pass

**Files:**
- Create: `tests/e2e/keyboard.spec.ts`, `tests/e2e/a11y-states.spec.ts`
- Modify: any component the checks flag

**Interfaces:**
- Consumes: all pages; mock scenarios.

- [ ] **Step 1: Write failing tests:** keyboard spec completes a full drill loop, a repeat loop and a mock call to its report using only the keyboard; `prefers-reduced-motion` emulation shows no level animation; a11y-states spec runs axe on states not covered by page tasks (privacy notice open, each limits banner for drill and mock, drill error with Retry, drill blocked mid-turn, call ended by the server, report pending, failed `generation-failed` and failed `no-transcript`, report not found, the not-found and error pages), on desktop and mobile.
- [ ] **Step 2:** Run `npx playwright test keyboard a11y-states`. Expected: any violations listed.
- [ ] **Step 3:** Fix every violation.
- [ ] **Step 4:** Run `npm run lint && npm run typecheck && npm test && npm run e2e`. Expected: all PASS.
- [ ] **Step 5: Commit** `test: add keyboard and state accessibility checks; fix findings`.
- [ ] **Step 6: Review gate (end of Phase 1).** Whole-phase review on the most capable model; Mariya walks through every flow in the browser and approves before Phase 2 is planned.
