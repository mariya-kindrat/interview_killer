# Review B: Phase 1 frontend plan

Date: 2026-12-04
Scope: B of 2. Task-by-task implementability, type consistency, fit with later phases, Review Focus coverage, sizing and order, overengineering. (Spec and decisions are reviewer A's scope.)
Material: `CLAUDE.md`, spec v4, `docs/superpowers/plans/2026-12-03-phase-1-frontend.md` (414 lines), roadmap.

Status: complete

## Verdict

**Approve with fixes.** The plan is well structured: every task has files, an Interfaces block, named tests and a review gate, and no step writes code that the tests already determine. The interfaces match decisions 0006, 0009 and 0010 well (PCM sink, typed `SpeakRequest`, server `endsAt`, report status union, `SettingsClient`). Two critical defects would block the implementer (the provider wiring in a Server Component layout, and a repeat loop that cannot return to feedback or run on the report page). Several important gaps would cause rework in Phases 2-4. All fixes are edits to the plan text; no redesign.

## Critical

**C1. Task 3 Step 3 (line 196): mock clients cannot be created in `layout.tsx` and passed to `ClientsProvider`.**
`layout.tsx` is a Server Component. Client objects have methods, which cannot cross the server/client boundary as props, and `readMockScenario()` reads `localStorage`, which does not exist on the server. Following the step literally fails at build or render.
Fix: add `src/client/mock/MockClientsProvider.tsx` (`"use client"`), which creates the three mock clients once (`useState(() => ...)`) and reads the scenario on the client only. `layout.tsx` renders `<MockClientsProvider>`. Add a test: `MockClientsProvider gives useClients the mock clients`. Add the file to the File Structure.

**C2. Task 4 vs Task 8 vs Task 10: the repeat loop cannot do what later tasks need.**
- Task 8 test `Stop returns to feedback` (line 303) has no event in `DrillEvent` (line 213). The `repeating` state (line 212) does not keep the `AnswerResult`, so returning to `feedback` is impossible. `RESET` goes to `idle`.
- Task 10 (lines 340, 344) opens `RepeatPanel` from the mock report, where there is no `useDrillTurn` or drill machine. No task defines who runs that loop.
- The repeating state has no too-short or scoring-error path, so Review Focus 2 and 3 do not hold during repeats.
Fix (simplest): take the repeat loop out of `drillReducer`. In Task 4 add `src/engine/repeat-machine.ts` with `repeatReducer` (`ready | recording | scoring | error`, events `RECORD`, `RECORDED`, `TOO_SHORT`, `RESULT`, `FAILED`, `RETRY`) and tests. In Task 8 add `useRepeatLoop(target: RepeatTarget)`, used by both `DrillScreen` (as a panel over the `feedback` state, so Stop just closes it) and `MockReportView`. Drop `repeating` and the `REPEAT*` events from `DrillState` and `DrillEvent`. If you keep it in `drillReducer` instead: add `result: AnswerResult` to `repeating`, add `REPEAT_STOP`, `REPEAT_TOO_SHORT` and `REPEAT_FAILED` events with tests, and still define a separate hook for the report page.

## Important

**I1. Task 3 before Task 4 creates two sources of truth for "passed".** The mock `submitRepeat` "passes on the third try" (line 192) whatever the score, while Task 8 also uses `isRepeatPassed`. Fix: move Task 4 (pure engine, depends only on Task 2) before Task 3. The mock computes `passed` with `isRepeatPassed` on scores that reach 85 with no blocking errors on the third try. The UI shows `RepeatResult.passed` and never recomputes it. Phase 3's server uses the same function.

**I2. No typed "limit reached" error at request time (Tasks 3, 4, 7, 10).** `getLimits` is read once, but in Phases 2-4 the spend guard refuses at `beginScoring` (token), `submitTurn`, `speak` and `startMockCall`. The interfaces have no way to tell "blocked" apart from "failed", so the UI would show Retry for a refused paid call. Fix: in Task 3 export `class LimitReachedError extends Error { reason: NonNullable<Limits["blocked"]>; resetsAt: string | null }` and document which methods throw it. In Task 4 allow `BLOCKED` from `ready`, `processing` and `error`, and test `BLOCKED during processing keeps no Retry`. Add scenario `"blocked-mid-turn"` and a Task 7 test.

**I3. `Limits.blocked` mixes drills and mock calls (Task 2, line 137).** A visitor can use up the daily mock call and still have drills, or the reverse. One `blocked` field cannot show that. Fix: document that `mockMinutes: []` means no call is available now, or add `mocksLeftToday: int | null`. Add a Task 10 test: `no mock minutes left disables Start call with the reason`.

**I4. `submitTurn` has no session (Task 3, line 175).** The spec's data model groups turns in a `PracticeSession` (mode `drill | topic | mock`, persona). The server in Phase 3 cannot record the mode or group a topic run. Fix: add `startSession(i: { mode: "drill" | "topic"; persona: Persona; topicId?: string }): Promise<{ sessionId: string }>` and a `sessionId` field in `submitTurn` and `submitRepeat`. The mock returns a UUID. One test.

**I5. Task 9: `DrillScreen` gives no result back (line 283 vs 319).** `TopicScreen` needs each answer's verdict and accuracy for the summary, and a Next action. `DrillScreen({ question })` has no callbacks. Fix: change the Task 7 signature to `DrillScreen({ question, onResult?(r: AnswerResult): void, onNext?(): void })`, render it with `key={question.id}`, and test that `onResult` fires once per feedback. Also say where `shuffle` comes from (URL `&shuffle=1`).

**I6. Review Focus gaps in the owning tasks.**
- RF2 in Task 7: no test listed. Add `release under 0.5 s shows "I didn't catch that, try again" and calls neither scoring stop nor submitTurn`.
- RF4: Task 6 tests only auto-stop. "Scoring continues automatically" belongs to Task 7. Add a DrillScreen test with fake timers: `holding past answerLimitSec stops capture and shows feedback without release`.
- RF7 in Task 10: only `time-up` is tested. Add scenario `"call-server-ended"` (or `"call-error"`) and the test `status ended with reason error ends the call screen and opens the report`.
- RF3 in Task 7: add the assertion `after a scoring Retry, submitTurn is called exactly once`.
- RF6 in Tasks 7 and 10: assert `beginScoring` and `startMockCall` are never called when blocked ("nothing paid starts").

**I7. Task 10: starting a call from an effect is a cost risk.** `CallScreen({ config, onEnded })` implies it calls `startMockCall` on mount. React StrictMode runs effects twice in development, which in Phase 4 creates two paid calls. Fix: start the call in the Start button handler (in `MockSetup` or the page) and pass the resulting `MockCall` to `CallScreen({ call, onEnded })`. Test: `Start call calls startMockCall once`.

**I8. Mock `speak` with `speechSynthesis` is not deterministic in headless Chromium (Task 3, line 192).** In headless Chromium, utterances may never fire `end`, so `ASKED` may never arrive and e2e tests hang or flake. Fix: the mock's `play()` resolves after `delayMs`. Speak through `speechSynthesis` only when a `ik:mock-voice` flag is set, for manual demos. Add a test: `speak play resolves without speechSynthesis`.

**I9. Undefined default settings (Tasks 2, 3, 11).** `createLocalSettingsClient().get()` with empty storage has no specified result, and Task 11 tests "default is 120" and "standard" in a component that does not own defaults. Fix: in Task 2 export `DEFAULT_SETTINGS: UserSettings` (first voice, `neutral`, `standard`, `hideQuestionText: false`, `120`, `privacyAcceptedAt: null`). Test it in Task 3: `get with empty storage returns DEFAULT_SETTINGS`.

**I10. Mock history is split between two clients (Task 3, line 192; Task 13).** `deleteItem` throws `HasHistoryError` "on an item with attempts", but attempts live in the practice mock, and stats, progress, attempts and reports have no specified mock data. Fix: a shared in-memory `mock-store.ts` (seeded attempts for 3 demo questions, 2 reports, one pending) used by both mocks. `submitTurn` appends to it. Add `HasHistoryError` to the Interfaces block. Add tests: `getQuestionStats reflects a submitted turn`, `listAttempts pages with nextCursor`, `listReports pages`.

**I11. The YAML format is not defined anywhere (Tasks 3, 13; spec 7 question bank).** The Phase 2 import script and the Phase 1 mock must agree on it. Fix: in Task 2 add `QuestionSetFileSchema` (parts > topics > questions with `key`, `prompt`, `referenceAnswer`, `keyPoints`, `kind`, no ids or versions) and the test `demo set exported to the file shape parses`. Note that re-import matches by `key`. Also `yaml-io.ts` (Task 13) holds only `downloadText`: rename it to `download-text.ts`, or move the parse and serialize code there and let the mock call it.

**I12. Task sizing.** Tasks 3, 7 and 10 are each too large for one reviewable diff:
- Task 3: 3 interfaces, 4 mocks, context, YAML, 18 tests. Split into 3a (practice interface, mock, context) and 3b (bank and settings interfaces, mocks, YAML).
- Task 7: 7 components, a hook, limits, privacy. Split into 7a (drill screen and turn hook) and 7b (limits banner and privacy notice).
- Task 10: split into 10a (setup and call screen) and 10b (report page, polling and report repeat via `useRepeatLoop`).

## Minor

- M1. Task 1 Step 4: "renders the home page component". The home page calls `redirect()`, which throws in RTL. Render the practice page's heading component instead. Note that page components that become async (`searchParams` is a Promise in Next 16) cannot be rendered by RTL, so test the client children.
- M2. Tasks 5-13 say "Run tests" with no exact command. Give one, for example `npm test -- tree settings` and `npx playwright test shell`. Add the four-check step before each commit, as Tasks 1 and 14 have.
- M3. Task 6 / Task 7: the `TalkButton` `state` type and `useDrillTurn().capture` are untyped. Export `type CaptureState` from `use-audio-capture.ts` and type `capture` as `ReturnType<typeof useAudioCapture>`. Replace `onFinished(cb)` registration with `stop(): Promise<CaptureResult>` or an `onFinished` option. That is simpler and avoids stale callbacks.
- M4. Task 6: add `downsampleTo16k handles 44.1 kHz input` (a rate that is not a whole multiple), and a TalkButton test for the `no-microphone` message.
- M5. Task 4: `BLOCKED; reason` and the `processing`/`error` `speech?` are loosely typed. Type `reason` as `NonNullable<Limits["blocked"]>`. Optionally split `processing` into two variants so `stage: "feedback"` always has `speech`. Add tests for `AGAIN` (feedback to ready) and `RESET`.
- M6. Task 5: no test for `PersonaPicker` or `TreeSearch`. Unspecified: which set the tree shows when `listSets` returns several (add `&set=<id>` or "first editable, else first"), and where the Mock tab and the Bank link navigate.
- M7. Task 7: no test that feedback is spoken (`speak` called with `{ kind: "feedback", attemptId }`), for `Again` and `Next`, or for the 75% `spendWarning` banner. Task 7 should own reading `answerLimitSec` (now stated in Task 11, line 357).
- M8. Task 10: no test for Mute, for the privacy notice before the first call, or for an unknown report id (add `not-found` handling).
- M9. Task 12: `ProgressPoint.contentStrong` is ambiguous (count or ratio?). Define it. Say where `AttemptHistory` appears on the progress page and how a question is chosen.
- M10. Task 13: name the dnd-kit packages (`@dnd-kit/core`, `@dnd-kit/sortable`, or the newer `@dnd-kit/react`) and add an install step, as Task 12 does for Recharts.
- M11. Task 3 (`yaml`) and Task 12 (`recharts`) install steps: add the `npm install` line to the step text so it is visible to a one-task implementer. Task 3 mentions only "yaml package".

## Interface fit with later phases (checked)

| Need (spec / decision) | Plan | OK? |
|---|---|---|
| Raw PCM streaming scoring (0010) | `PcmSink.write(Int16Array)`, `ScoringSession`, `beginScoring`, `scoreRecording(wav)` retry | Yes |
| Typed speech, no free text (0006) | `SpeakRequest` union, test `rejects free text` | Yes |
| Server-controlled live calls (0009) | `MockCallConfig` holds ids only; `endsAt` from the server; `end()` resolves on server confirm | Yes; see I7 |
| Limits and blocked states | `getLimits`, `blocked`, `resetsAt`, `spendWarning` | Partly: I2, I3 |
| Report pending/ready/failed | Discriminated union plus polling and retry | Yes |
| Settings via client | `SettingsClient`, `useSettings` | Yes; I9 |
| Practice sessions (data model) | Missing | I4 |

## Overengineering (could cut without hurting production readiness)

- `PersonaPicker` in the header duplicates voice and temperament in `SettingsForm`. Keep one (the header picker writing settings is enough), or make `SettingsForm` reuse `PersonaPicker`.
- `buildMockPlan` on the client only shows a count. Show `max(1, floor(minutes / 4))` from a shared constant and build the plan function with the server work in Phase 4, or keep it in the engine but drop its client use.
- `MockReportSummary` and `ReportsList` pagination in Phase 1: fine to keep, since cursor pagination is a spec rule. No cut.
- Everything else is proportionate. The audio downsampling helper is needed (some browsers refuse to connect a mic stream to a 16 kHz `AudioContext`).

## Missing from the plan (spec features with no task)

- A separate Reports page (spec 10 lists Practice, Progress, Reports, Settings). The plan folds it into Progress. Fine, but say so, and link "Reports" in the sidebar.
- Error and not-found pages (`error.tsx`, `not-found.tsx`) for the app and the report route.
- Repeat loop from the mock report: covered only once C2 is fixed.
