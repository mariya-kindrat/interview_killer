# Final consistency check (2026-12-04)

Status: done. Read-only check, nothing fixed.

Compared: spec v5 (`docs/superpowers/specs/2026-12-03-interview-killer-design.md`, sections 7, data model, 9-11, 13, 14), decisions 0001-0011, Phase 1 plan (`docs/superpowers/plans/2026-12-03-phase-1-frontend.md`), roadmap, `CLAUDE.md`.

## Verdict

**Consistent on every contract item checked.** There are no conflicts in names, fields, statuses or numbers between the spec and the plan. A short fix list of stale references and small gaps remains (below). None of them blocks Task 1.

## Checked and consistent

| Item | Result |
|---|---|
| PracticeClient methods | `startSession({ mode: "drill"\|"topic", persona, topicId? }) -> { sessionId }`; `submitTurn` and `submitRepeat` carry `sessionId`; `beginScoring`, `scoreRecording`, `speak` (typed `SpeakRequest`), `startMockCall`, `submitMockTranscript`, `getMockReport`, `retryMockReport`, `getLimits`. These match spec 7 and 0010. The SpeakRequest kinds match 0006 exactly. |
| Limits shape | `limits.drill { scoringLeftToday, blocked, resetsAt }`, `limits.mock { minutes, tiers, blocked, resetsAt }`, `spendWarning` (owner, 75%). Matches spec 7/10/11 and 0005. |
| BlockReason | `daily-quota` \| `spend-cap` \| `demo-budget` everywhere. |
| LimitReachedError | `{ reason, resetsAt }`. The plan's thrower list (speak, beginScoring, scoreRecording, submitTurn, startMockCall) maps to the spec's "token, turn, speech, call start". `submitRepeat` is correctly excluded because `/api/repeats` has no paid call. Blocked state never shows Retry, in both docs. |
| MockReport status | `pending` \| `ready` \| `failed` in the spec data model, 0007 and the plan. |
| Call end reasons | `time-up` \| `user-ended` \| `server-ended` \| `error` in 0009 and the plan (`MockEndReason`). |
| QuestionSetFileSchema | parts > topics > questions `{ key, prompt, referenceAnswer, keyPoints, kind }`, no ids or versions, re-import by `key`. Spec 7 and plan Task 2/5 agree. |
| Data model vs schemas | Attempt kind, PronunciationScore (mode, nullable completeness/prosody, 7 error types), UserSettings fields, temperaments, question kinds, tiers `standard`\|`premium`: all agree. |
| Recording rules | Drill and repeat audio stays local only (WAV in memory, never uploaded). Only Mariya's mock recording is stored (Opus, 30 days). Visitors' recordings are never stored. Spec 11/13, 0007, 0010, 0011, plan Global Constraints and the PrivacyNotice copy all agree. |
| Visitor quota | 6 Azure scoring tokens/day (answers and repeats), one 3-minute `standard` mock call/day, separate per mode. Spec 11, 0005 and plan Task 4 mock values all agree. |
| Repeat scoring and pass rule | Scripted single-shot (`recognizeOnceAsync`, miscue on). Pass rule: accuracy >= 85 with no `mispronunciation`/`omission`/`insertion`; break and monotone errors do not block. Spec 7/14/15, 0002, 0010 and plan Task 3 agree. The plan's `REPEAT_MAX_SECONDS = 20` fits 0010's "under 30 s". |
| Models per route | Drill: `claude-sonnet-5-5`. Mock report: `claude-opus-5-5`. Haiku 5.5 only in the later eval. Spec, 0002, roadmap Phases 3/4 and CLAUDE.md agree. |
| Spike placement | After Tasks 1-2, before Task 3. Spec 5/13, 0008, plan Order and the "Provider spike" section, roadmap rows 1a / Spike / 1b all agree. If the spike changes things, the plan updates the Interfaces of Tasks 4, 7 and 12. These are the right tasks (practice client, audio capture, mock call). |
| Roadmap task refs | 1a = Tasks 1-2, 1b = "Tasks 3 onward (see the plan's task map)". Matches the plan's 17-task map. |

## Fix list

1. **Plan cites spec v4.** Plan line 11 says "`...interview-killer-design.md` v4". It should be **v5** (the roadmap line 3 already says v5).
2. **0010 has a stale task number.** `docs/decisions/0010-raw-pcm-audio-and-streaming-scoring.md`, Consequences, says "Phase 1 Task 6 is a PCM capture hook". It should be **Task 7** (plan task map: 6 Shell and tree, 7 Audio capture). The same bullet list says the drill machine has a two-stage `processing` state "(`scoring`, `feedback`)". The plan's states are `scoring` -> `thinking`, with error stages `scoring` | `feedback`. Suggested wording: "two stages, scoring and feedback (`scoring`, `thinking` states)".
3. **CLAUDE.md progress log is stale.** Lines 138-142 say "detailed Phase 1 plan (14 tasks ...)" (now **17 tasks**), "$40/month spend cap" (now owner budget default **$34, not a hard ceiling, plus a $5 hard visitor pool**, 0004), and "Next: independent architecture review, then Phase 1 Task 1". The next step is now Task 1, then the spike after Task 2. Suggest appending a dated entry rather than rewriting history.
4. **CLAUDE.md turn states miss "Thinking".** Line 66 lists "Speaking, Your turn, Listening, Scoring, Feedback". Spec section 4 and plan Task 8 `InterviewerPanel` also have **Thinking**: "Speaking, Your turn, Listening, Scoring, Thinking, Feedback".
5. **CLAUDE.md names only `drillReducer`.** Line 49 says turn logic is "driven by `drillReducer`". The plan also has `repeatReducer` (Task 3). Suggest "driven by `drillReducer` and `repeatReducer`".
6. **MockReport failure reasons are not listed in the spec.** The spec data model says "error reason, for example `no-transcript`". The plan lists exactly `no-transcript` | `generation-failed`, with Retry only for `generation-failed`. That reflects Review A R3 and Review B. 0007 still says the UI "offers Retry on `failed`" without the exception. Correct value: the plan's. Suggest the spec data model and 0007 list both reasons and say "no Retry for `no-transcript`".
7. **Rescore token count (clarification).** Plan Global Constraints and Task 4 say a rescore (`scoreRecording`) also uses one scoring unit. Spec 11 and 0005 say "every answer and every repeat attempt". This does not conflict, because each Azure scoring session needs a token. Spec 11 could add "(a rescore also uses one)" so the visitor number reads exactly the same in both places.
8. **Reports page vs section.** Spec 10 lists Pages: Practice, Progress, Reports, Settings. The plan makes Reports a section of `/progress` (`#reports`, sidebar link points there) and adds `/mock`, `/mock/report/[id]` and `/bank`. The plan states this on purpose. Either accept it in the spec (one line in section 10) or note Mariya's approval.
9. **Drill "Stop" option.** Spec 9 drill step 7 lists "Repeat sentence, Answer again, Next, **Stop**". Plan Task 8 `DrillActions` has Repeat, Again and Next only (topic mode has End, Task 11). The spec wireframe also shows no Stop. Either drop "Stop" from spec 9 or add it to the plan.

## Not issues (checked)

- `LiveTransport.startCall -> { callId, sdpAnswer, endsAt }` (0009) vs the route's `{ sessionId, sdpAnswer, endsAt }` (spec 7): different layers, consistent.
- Owner mock minutes 10/20/30/45 appear only in the plan (mock values). The spec leaves them to config, so this is not a conflict.
- `LimitReachedError.resetsAt: string | null` in the plan. The spec does not give a type, so this is compatible.
