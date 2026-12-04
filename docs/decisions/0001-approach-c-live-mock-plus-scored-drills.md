# 0001: Approach C, live mock interview plus scored drills

Status: Accepted (2026-12-04, Mariya)

## Context

Mariya wants practice that feels like a real interview and also measurable feedback on her American English. Measured per-word pronunciation scores need a turn-based pipeline. A real-interview feel needs a speech-to-speech model. No single provider does both well.

## Options

- A. Live only: a speech-to-speech model for everything. Most natural; no measured scores; repeat loop hard to control.
- B. Turn by turn only: record, score with Azure, Claude feedback, spoken feedback. Measurable and testable; pauses, no interruptions.
- C. Both: B for drill and topic, A for the mock interview with scored analysis.

## Decision

C. Drill and topic are turn by turn; the mock interview is a live call. Refinement from the review: the same Azure scorer runs in the browser during the mock call on her microphone track (see 0007), so both modes share one `SpeechScorer`, and post-call work is one Claude report.

"The interviewer interrupts" is not promised until the spike (0008) shows how it works: half-duplex models need an app-triggered interruption; a full-duplex model (GPT-Live) can do it natively (0003).

## Consequences

- About 30-40% more work than B; one shared session, turn and persona model from the start.
- Mock pronunciation scores are measured, not the live model's impressions.
- Interruption behavior depends on the provider chosen in 0003.

## Sources

- Review `docs/reviews/2026-12-03-architecture-phase-1.md`, sections 2.1 and 2.2
- Spec section 6
