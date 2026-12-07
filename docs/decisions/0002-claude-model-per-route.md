# 0002: Claude model per route

Status: Accepted (2026-12-04, Mariya); eval scope amended after spike item 5 (2026-12-07, Mariya)

## Context

The spec used Claude Opus 5.5 for all feedback. Drill feedback is short, frequent and latency-sensitive; mock reports are long, rare and quality-sensitive. Opus 5.5 and Sonnet 5.5 also changed API behavior that the integration must follow.

## Options

- (a) Opus 5.5 everywhere: about $12.60/month for 300 drill turns.
- (b) Sonnet 5.5 for drill feedback, Opus 5.5 for mock reports: about $6.30 + $1.80.
- (c) Haiku 5.5 for drill feedback, Opus 5.5 for reports: about $0.30 + $1.80; grammar nuance may be weaker.

## Decision

(b). Model ids live in server config, behind `FeedbackModel`:

- Drill and topic feedback: `claude-sonnet-5-5`, effort set explicitly (start at `medium`, tune with the eval).
- Mock report: `claude-opus-5-5`, effort set explicitly to `high` (its default is `medium`).
- Later, a 20-answer eval set from the demo questions compares Sonnet 5.5 with `claude-haiku-5-5` and `claude-opus-5-5` at `medium` (and effort levels, including `low`). Per the owner's guidance, quality decides, not cost: switch only if another model matches or beats Sonnet on the eval.

API rules for both routes:

- Structured outputs via `output_config.format` (the SDK's `messages.parse` with a Zod schema). Never forced `tool_choice` (400 on these models). Keep the feedback schema simple (structured outputs support a JSON Schema subset); Zod validates the rest.
- Thinking cannot be disabled on Opus 5.5; leave adaptive thinking on and control depth with effort.
- Server-side refusal fallbacks on (`fallbacks: "default"`, beta `server-side-fallback-2026-07-01`); always check `stop_reason` before reading content.
- Untrusted text (question, reference answer, her transcript) goes in delimited user content, never in the system prompt.
- Repeat attempts never call Claude: pass or fail comes from Azure scores only (`isRepeatPassed`).

## Consequences

- Drill feedback is faster and cheaper; reports keep the strongest model.
- One eval set is needed in Phase 3 before any model change.
- Record actual `usage` per call (exact cost) in the spend guard (0004).
- Spike item 5 (2026-12-07, one sample, `docs/reviews/2026-12-05-provider-spike.md`): both models returned a valid `FeedbackSchema` with no schema changes. Sonnet 7.9 s and $0.011, Opus 10.6 s and $0.028. Sonnet miscounted words per minute and "corrected" a speech restart; Opus did neither. Hence Opus joins the eval, and:
  - Words per minute is computed in code from the transcript and Azure duration and passed to the model; the model does not count.
  - About 8 s before feedback is long for a drill turn: stream the response with `spokenSummary` and the verdict first, and measure time to first spoken words in the eval.

## Sources

- Review sections 2.5 and 5 (cost table)
- Anthropic models and pricing (claude-api reference, cached 2026-11-03): https://platform.claude.com/docs/en/about-claude/pricing
