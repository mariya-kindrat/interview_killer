# Interview Killer

Voice-first interview practice app (product name in the UI: "Interview Killer"). Mariya practices junior full stack developer interviews and American English by voice with an AI interviewer. Personal tool first, public portfolio project second: build it production ready, able to scale to millions of users.

## Source of truth

Read these before any work. If this file and the spec disagree, the spec wins; flag the conflict.

- Design: `docs/superpowers/specs/2026-12-03-interview-killer-design.md`
- Roadmap (5 phases): `docs/superpowers/plans/2026-12-03-roadmap.md`
- Current plan: `docs/superpowers/plans/2026-12-03-phase-1-frontend.md`
- Decision records: `docs/decisions/NNNN-title.md`
- Reviews: `docs/reviews/YYYY-MM-DD-<scope>.md`
- Question content source (private, read only, never copy into this repo): `/Users/mariakindrat/Desktop/resume/cv/interview_guide/*.md`

## Working rules (from the owner)

- Simple, incremental steps. Validate each step before the next. Do not overengineer; no defensive code without a reason.
- Use the latest stable APIs as of now. Check current docs (context7 or official docs) instead of relying on memory for library APIs.
- Debugging: reproduce, prove the root cause with evidence, then fix. No workarounds, no guessing. One test at a time.
- No emojis in code, UI copy, logs or commit messages.
- npm for this project. Python helper scripts only via `uv run` (never `python3`, never `pip install`).
- Clear, concise docstrings (TSDoc on exported functions); few comments elsewhere. Short modules, short functions, clear names.
- README stays concise.
- Every task: tested, reviewed, and approved by Mariya before the next task starts.

## Tech stack

Next.js 16 (App Router), React 19, TypeScript strict, Tailwind CSS 4, shadcn/ui (Radix), Zod 4, dnd-kit, Recharts, `yaml`, Vitest, React Testing Library, Playwright + axe-core, GitHub Actions. Later phases: Clerk, PostgreSQL on Neon, Prisma 7 (pin every Prisma package to `@7`), Vercel Blob (private), Vercel Workflows, Azure AI Speech on an S0 resource (pronunciation scoring in the browser on raw PCM, HD neural TTS), GPT-Live-1.1 (`gpt-live-1.1`) for the live mock interview (decision 0003), Anthropic Claude Sonnet 5.5 (`claude-sonnet-5-5`) for drill feedback and Claude Opus 5.5 (`claude-opus-5-5`) for mock reports (decision 0002), Sentry, Vercel Hobby.

Do not add a dependency that the plan does not name without asking.

## Commands

Defined in Phase 1 Task 1. Run all four before every commit:

```bash
npm run lint        # ESLint
npm run typecheck   # tsc --noEmit
npm test            # Vitest (unit + component)
npm run e2e         # Playwright (desktop + mobile, fake microphone)
npm run dev         # local dev server
```

## Architecture rules

- **UI never calls providers directly.** UI uses `PracticeClient`, `QuestionBankClient` and `SettingsClient` (`src/client/`). Phase 1 uses mock implementations via `ClientsProvider`; later phases swap in server-backed ones. Audio is raw 16 kHz PCM streamed to a scoring session (decision 0010); speech is requested by typed reference, never free text (0006); live calls are created and closed by the server with the REST hangup, no sideband (0009); the browser uploads the mock transcript at the end of a call and that upload starts the report (0007). Only Mariya's mock recordings are stored; drill and repeat audio is replayed in the browser and never stored (0011). Provider interfaces: `SpeechScorer` runs in the browser; `VoiceSynth`, `LiveTransport` and `FeedbackModel` run on the server.
- **Domain types come from Zod schemas** in `src/domain/schemas.ts` (`z.infer`). One definition for validation and typing. Validate at every boundary (API input, provider output, imports).
- **Turn logic is pure TypeScript** in `src/engine/` (no React, no browser APIs), driven by `drillReducer` and `repeatReducer`. Unit test them directly.
- **Feature folders** in `src/features/<feature>/`; files that change together live together. One responsibility per file; split files that pass about 200 lines.
- **Server Components by default**; add `"use client"` only to components that need state, effects or browser APIs, as low in the tree as possible.
- **Selection state in the URL** (`/practice?mode=drill&q=<id>`), user preferences in `useSettings` over `SettingsClient` (localStorage in Phase 1, database later).
- **Scale (spec section 16):** stateless servers, pooled DB connections, indexed and paginated queries, heavy work in background jobs, per-user and global limits in config, ownership checks in every data access function (not only middleware), timeouts and retries on provider calls.

## Code style

- TypeScript `strict`; no `any`, no non-null `!` without a reason; prefer `type` unions over enums.
- Names: components `PascalCase.tsx`, hooks `use-thing.ts` exporting `useThing`, other modules `kebab-case.ts`, tests mirror source paths under `tests/unit/` with `.test.ts(x)`.
- React: derive values during render instead of syncing state with effects; stable `key`s (ids, never index); no prop drilling past two levels (use context or composition).
- Styling: Tailwind utilities and shadcn components; design tokens via CSS variables; no inline style objects except dynamic values (for example the level meter).
- Errors: show a clear message with a next action (Retry, how to allow the microphone); never swallow errors silently.

## Design and UX rules

- Layout from spec section 10: question tree on the left (drawer on small screens), header with mode tabs, voice, temperament, timer; main practice area.
- Always show the turn state: Speaking, Your turn, Listening, Scoring, Thinking, Feedback. Announce changes with `aria-live="polite"`.
- Accessibility target WCAG 2.2 AA: full keyboard use (Space = hold to answer outside text fields), visible focus, labels on every control, color never the only signal (scores also have text), `prefers-reduced-motion` respected, touch targets at least 24x24 px.
- Copy: American English, short, friendly-professional. Interviewer wording comes from persona and temperament (`kind`, `neutral`, `tough`); scores never change with temperament.
- Mobile works; desktop is the main target.

## Testing rules

- TDD: write the failing test, see it fail, implement, see it pass.
- Queries by role and accessible name (`getByRole`) first; `userEvent` for interactions; no testing of implementation details.
- Mock clients and seeded randomness keep tests deterministic. Fake timers for time limits.
- Playwright uses Chromium fake media flags (`--use-fake-ui-for-media-stream`, `--use-fake-device-for-media-stream`) and runs desktop and Pixel 7 projects.
- Each task's tests plus the Review Focus cases in the plan must pass. Accessibility (axe, WCAG 2.0/2.1/2.2 A and AA tags) on every page.

## Privacy and security

- **Never commit private guide content** or anything derived from it. It lives in `private/` (git-ignored) and, from Phase 2, in the database. Only the generic demo set is committed.
- Secrets only in `.env.local` (git-ignored) and Vercel env; commit `.env.example` with names only. Never print secret values.
- Browser gets only short-lived tokens. No `NEXT_PUBLIC_` variable may hold a secret. Mark server-only modules with `import "server-only"`.

## Git workflow

- Branch per task: `phase-1/task-<n>-<short-name>`; merge to `main` after approval.
- Conventional commits (`feat:`, `fix:`, `test:`, `chore:`, `docs:`), small and focused, ending with the attribution line given by the session.
- Commit only after all checks pass. Never commit to `main` directly, never force-push `main`, never push without Mariya's go-ahead.
- This repo is on an exFAT drive: `git config core.fileMode false`; `._*` and `.DS_Store` are git-ignored.

## Task workflow (every task)

1. Read the task in the current plan, its Interfaces block, the Global Constraints and Review Focus.
2. Create the task branch.
3. Implement with TDD in small steps.
4. Run `npm run lint && npm run typecheck && npm test && npm run e2e`; all green.
5. Fresh independent review of the diff against the task and spec; fix findings.
6. Show Mariya what changed and how to see it; wait for approval.
7. Commit, merge, tick the task's checkboxes in the plan.
8. Append a short summary to the Progress log at the end of this file.

## Evaluation gates

Mariya requires every step, decision and section to be evaluated thoroughly. Nothing moves forward on an unreviewed result.

| Gate | When | Who reviews | Output |
|---|---|---|---|
| 1. Architecture | Before Phase 1 code, and before each new phase's plan is executed | Fresh reviewer on the most capable model, with web research on current provider APIs | `docs/reviews/<date>-architecture-<phase>.md`; decisions recorded; Mariya approves |
| 2. Decision | Any significant choice (provider, library, data shape, pattern, deviation from the plan) | The main session writes it up; a fresh reviewer checks it if it is costly to reverse | `docs/decisions/NNNN-title.md` (context, options, choice, consequences, status); Mariya approves |
| 3. Task | End of every task | Spec-compliance review, then code-quality review, by fresh reviewers; the main session re-runs all checks | Findings fixed; summary in the Progress log; Mariya approves |
| 4. Phase | End of every phase | Whole-phase review on the most capable model, plus Mariya walking through every flow | `docs/reviews/<date>-phase-<n>.md`; Mariya approves before the next phase is planned |

Rules:

- Reviewers get the material to judge (spec, task, diff, decision), never the author's conclusions.
- A finding is either fixed, or answered with evidence and accepted by Mariya. Nothing is silently dropped.
- Claims need proof: command output, test results, screenshots, links to current docs.
- Keep decision records short: one page.

## Subagent management

Use subagents for the task-by-task flow (superpowers:subagent-driven-development) when Mariya chooses it.

- **One implementer at a time.** Never run two subagents that edit the same files. Parallel subagents only for read-only research or independent reviews.
- **Implementer brief:** the full task text, its Interfaces block, Global Constraints, Review Focus lines for that task, and this file. Nothing else is assumed known.
- **Reviewer brief:** the task text, the spec section, and the diff. Do not pass the implementer's conclusions; the reviewer forms its own view. Use the most capable model for reviews and the end-of-phase review.
- **Subagents do not:** commit, push, merge, edit `CLAUDE.md`, change settings or permissions, add unplanned dependencies, or touch `private/`. The main session does those after approval.
- **Reports:** what changed (files), test results with the command output, open questions, anything skipped. Claims without test output are not accepted.
- Verify a subagent's claims (run the checks) before presenting results to Mariya.

## Progress log

Append one entry per completed task or section: date, what was done, test status, decisions, open items.

### 2026-12-03: Planning complete

- Design approved: approach C (live mock interview over a realtime voice model plus turn-by-turn scored drills), editable per-user question bank, $40/month spend cap, anyone can sign in to the demo set, production practices for scale (spec section 16).
- Roadmap with 5 phases and the detailed Phase 1 plan (14 tasks, frontend on mocked services) written and self-reviewed.
- Project created at `/Volumes/mary_ssd/interview_killer` (exFAT: symlinks work; `core.fileMode false` and `._*` ignore needed).
- Decided by Mariya: product name "Interview Killer"; execution subagent-driven; every step, decision and section evaluated thoroughly, starting with the architecture.
- Next: independent architecture review (gate 1), then Phase 1 Task 1.

### 2026-12-04: Architecture gate passed (gate 1)

- Architecture review (`docs/reviews/2026-12-03-architecture-phase-1.md`) found 3 critical issues: cost, live-call control, audio format. Mariya approved all recommendations (D1-D7): Sonnet 5.5 for drill feedback and Opus 5.5 for mock reports; live provider chosen by the spike (gpt-realtime-2.1-mini vs GPT-Live-1.1); Azure HD voices; Azure scoring live in the browser; spike before Task 3.
- Mariya's cost stance: "the app only for me even though it should be prod ready as it goes to portfolio, so costs are ok." Owner budget $34 default, not a hard ceiling; visitor pool $5, hard (O1).
- Planning docs reviewed twice more (`2026-12-04-review-a-spec-decisions.md`, `2026-12-04-review-b-phase-1-plan.md`); all findings applied. Owner answers O2 (only mock recordings stored, 30 days; drill answers replayable but not stored), O3 (Azure budget alert only), O4 (every scoring token counts for visitors), O5 (prepaid OpenAI and Anthropic credits and Azure S0 before the spike).
- Result: spec v5, decisions 0001-0011, roadmap with the spike between Tasks 2 and 3, Phase 1 plan with 17 tasks. The final consistency check (`2026-12-04-final-consistency-check.md`) found contracts matching; its 9 small fixes were applied.
- Approved by Mariya on 2026-12-04: spec v5 and the 17-task Phase 1 plan.
- Next: Phase 1 Task 1 (subagent-driven), in a fresh session started in this folder.


### 2026-12-04: Phase 1 Task 1 complete (scaffold, tooling, CI)

- Next.js 16.5 (App Router, Turbopack, `cacheComponents` and `partialPrefetching` on as framework defaults), React 19.3, TypeScript 5.9 strict, Tailwind 4.3, shadcn (preset `radix-nova`, neutral, CSS variables), Vitest 5 + RTL, Playwright 1.65 (desktop + Pixel 7, fake media), GitHub Actions CI (lint+typecheck, unit, e2e; actions v7; push on `main` and pull requests).
- `/` redirects to `/practice`, which renders `PracticeHeading`. `typecheck` is `next typegen && tsc --noEmit` so CI works on a clean checkout. Vitest config is `vitest.config.mts`; `vitest.setup.ts` registers RTL `cleanup` (globals off).
- Tests: lint, typecheck, 1 unit, 2 e2e green. Review: 1 critical + 4 important findings fixed in one round; re-review clean.
- Decisions by Mariya: React Compiler removed (it came from a stale local create-next-app preference, not a choice); `radix-nova` kept.
- Open: TypeScript 7.0.2 is the latest stable; upgrade needs a compatibility check (Next 16.5, typescript-eslint) and a decision record. CI has not run on GitHub yet (nothing pushed).
- Next: Task 2 (domain schemas and demo question set), then the provider spike.

### 2026-12-04: Phase 1 Task 2 complete (domain schemas and demo set)

- `src/domain/schemas.ts` (all Task 2 Zod 4 schemas, `VerdictSchema`, `DEFAULT_SETTINGS`), `types.ts` (`z.infer` exports), `voices.ts` (4 voices), `src/client/mock/demo-set.ts` (2 parts, 4 topics, 16 questions; first-person sample answers about a fictional recipe planner). Zod 4.6.7 added.
- Boundaries tightened beyond the plan: non-negative numbers, non-empty ids and keys, `version` starts at 1, datetimes via `z.iso.datetime()` (UTC `Z` only; servers must send `toISOString()`).
- Tests: lint, typecheck, 19 unit, 2 e2e green. Review: 1 important finding (demo answers worded close to the private guide), fixed in two rounds; final n-gram check against the guide clean. Stray `sed -i -E` backup removed: use `sed -i ''` on macOS.
- Decisions by Mariya: keep `schemas.ts` as one file (270 lines, plan names one file); commit Next's generated `AGENTS.md`. Remote `origin` set to github.com/mariya-kindrat/interview_killer (not pushed).
- Open: `cn` npm dependency from Task 1 (investigate next); optional: closure reference answer could state the definition first for Phase 3 feedback.
- Next: provider spike (decision 0008), then Task 3.

### 2026-12-04: Pushed to GitHub; spike setup

- GitHub's own "Initial commit" (Apache 2.0 `LICENSE`, 2-line README) merged with `--allow-unrelated-histories`, keeping the license and our README; `main` pushed. First CI run green (lint, unit, e2e).
- `cn` checked: shadcn's official package (replaces `clsx` + `tailwind-merge`, provenance attested); kept without a decision record (Mariya).
- OpenRouter considered for the spike and not used: no realtime voice API, no Azure scoring; providers are called directly.
- Spike keys documented in `docs/setup/provider-keys.md`; `.env.example` committed (names only); `.env.local` created locally (git-ignored).

### 2026-12-07: Provider spike complete (decision 0008)

- Ran on the throwaway branch `spike/providers` (not merged); results in `docs/reviews/2026-12-05-provider-spike.md`, brought to `main` as docs only.
- Azure scoring in the browser on AudioWorklet PCM confirmed (item 1). Server-created live calls with REST hangup confirmed for both providers (item 2); 0009 holds with GPT-Live's `/v1/live/sessions` endpoints.
- Listening test (item 3): GPT-Live-1.1 picked for the mock interview (0003). Neither model cuts off rambling answers, so the UI does not promise interruptions.
- Azure HD voices (item 4): shortlist Andrew, Ava3, Aria, Steffan; SSML pacing inaudible, temperament from wording only (0006).
- Claude feedback (item 5): `FeedbackSchema` works as a structured output on Sonnet 5.5 (7.9 s, $0.011) and Opus 5.5 (10.6 s, $0.028); Opus added to the Phase 3 eval, wpm computed in code, streaming planned (0002).
- Spec v5.1, roadmap Phase 4 and 0009 updated with the results.
- Open: `src/domain/voices.ts` to the new shortlist; check the Phase 1 plan interfaces against the spike results before Task 3; live tier mapping before Phase 4.

### 2026-12-07: Spike follow-ups

- `src/domain/voices.ts` now offers the spike shortlist (Ava, Aria, Andrew, Steffan; Ava first, default unchanged); 2 new unit tests.
- Phase 1 plan checked against the spike results (Tasks 4, 7, 12): no type changes needed. Added: `ScoringSession.stop()` times out instead of hanging; how the real GPT-Live call fills captions, status, speaking and end reason; the confirmed microphone constraints.
- Kept as planned: `downsampleTo16k` (the spike resampled with a 16 kHz `AudioContext`, tested in Chrome only); `submitTurn` returns the whole `Feedback` (streaming the spoken summary first is a Phase 3 interface change, decided after the eval, 0002).
- Next: Task 3 (interview engine).

### 2026-12-07: Phase 1 Task 3 complete (interview engine)

- `src/engine/`: `buildTopicPlan` (non-archived, by position or seeded shuffle), `plannedQuestionCount` (4 minutes per question), `isRepeatPassed` (accuracy >= 85, no mispronunciation, omission or insertion), `drillReducer` and `repeatReducer` (pure, invalid events return the same state).
- Rulings beyond the plan: FAILED only where a stage exists; repeat BLOCKED from every state but `passed`; RECORD only from `ready`; FEEDBACK and RESULT ignored unless their `attemptId` matches the current attempt (late results from an earlier attempt are dropped).
- Tests: lint, typecheck, 47 unit (26 engine), 2 e2e green. Review approved; 4 minor findings fixed in one round; re-review approved.
- Next: Task 4 (practice client interface and mock practice client).

### 2026-12-07: Phase 1 Task 4 complete (practice client and mock)

- `src/client/practice-client.ts` (`PracticeClient`, `LimitReachedError`, call and scoring types); `src/client/mock/` (mock client, scenarios via localStorage `ik:mock-scenario`, shared `MockStore` with seeded attempts and reports, deterministic results); `src/audio/pcm.ts` (`PcmSink`).
- Rulings: daily-quota, spend-cap and demo-budget block drill and mock and make paid calls throw `LimitReachedError`; spend-cap is the owner's (role owner); mock-quota is visitor-only; a visitor at 0 scoring is blocked up front while the last answer's feedback still arrives; question stats count answers only (repeats listed with verdict null); `ScoringSession.stop()` timeout is a real-client contract, documented only.
- Tests: lint, typecheck, 78 unit, 2 e2e green. Review: 3 important findings fixed in one round (plus 2 minors); re-review approved.
- Open for Phase 3: `submitTurn`/`submitRepeat` send no answer duration, while the spec stores `Attempt.duration`; decide with the server API. Other minor notes are in the SDD ledger for the end-of-phase review.
- Next: Task 5 (bank and settings clients, YAML format, client providers).

### 2026-12-07: Phase 1 Task 5 complete (bank and settings clients, YAML, providers)

- `QuestionBankClient` (+ `HasHistoryError`) with an in-memory mock (import logic in `mock-bank-import.ts`), `SettingsClient` over localStorage `ik:settings` (validated, falls back to `DEFAULT_SETTINGS`), `src/domain/question-set-file.ts` (to/from YAML, path-named errors, duplicate keys rejected), `ClientsProvider`/`useClients` and `MockClientsProvider` in the root layout. `yaml` 2.9.1 added.
- Rulings: import matches parts and topics by title, questions by key; missing items archived; version bumps only on real change (export-then-import is a no-op); saving a question under another topic moves it; archiving a part or topic hides its descendants.
- Fix to Task 4 files: the mock store and practice client read the clock lazily, because `cacheComponents` prerenders Client Components and a render-time clock read is a build error.
- Tests: lint, typecheck, 100 unit, 2 e2e green. Review: 1 important finding (duplicate keys) and 9 minors fixed in one round; re-review approved.
- Notes for later tasks: Task 6 reads settings in the browser only; Task 16: drills speak prompts from the static demo set, so bank edits are not spoken yet.
- Next: Task 6 (app shell, persona picker, question tree, error pages).
