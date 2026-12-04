# 0008: Provider spike before Phase 1 Task 3

Status: Accepted (2026-12-04, Mariya). Updated 2026-12-04 (Mariya): spike funding set up first (O5); item 2 verifies REST hangup instead of a sideband close (Review A R4, R14); item 1 uses single-shot repeats (R7).

## Context

The Phase 1 client interfaces (practice client, audio capture and mock call tasks) depend on four unverified assumptions: Azure browser streaming with AudioWorklet PCM input, closing a live call from the server, interruption behavior, and voice quality.

## Options

- (a) Spike first: about one day, under $5, local only.
- (b) Build Phase 1 as planned and adjust later.

## Decision

(a), after Tasks 1-2 and before Task 3. Throwaway branch `spike/providers`, never merged; keys only in `.env.local`. **Before the spike, Mariya** buys prepaid OpenAI and Anthropic credits (auto-recharge off; minimum purchases apply) and creates a paid-tier **S0** Azure Speech resource (F0 allows only 1 concurrent request).

Measure and record:

1. Azure: AudioWorklet 16 kHz PCM into the browser SDK; time from release to final score; continuous unscripted on a 2-minute answer; scripted repeat with single-shot `recognizeOnceAsync` and miscue on; which fields come back (completeness, prosody, error types); token refresh; best `getUserMedia` constraints.
2. Live call: `POST /v1/realtime/calls` from a local server with the API key; where the `call_id` comes from in the create response (one guide says the `Location` header, unverified); `POST /v1/realtime/calls/{call_id}/hangup` actually ends the WebRTC call, and a repeated hangup returns 404; for GPT-Live, how a session is created and closed (it may not use an SDP exchange).
3. Listening test (about 30 minutes): gpt-realtime-2.1-mini vs GPT-Live-1.1 on a short interview plan with the tough persona: plan following, interruptions, naturalness, latency, cost per minute.
4. Azure HD voice shortlist (4 voices) and SSML pacing for the three temperaments.
5. One Claude drill feedback call on each of Sonnet 5.5 and Opus 5.5 with structured outputs, to check the schema and latency.

Results go to `docs/reviews/<date>-provider-spike.md`; they decide 0003 and confirm or change the practice client, audio capture and mock call interfaces in the Phase 1 plan.

## Consequences

- About one day before Task 3; Phase 1 interfaces rest on evidence.
- If an assumption fails, the affected decision record is revised before Task 3.

## Sources

- Review sections 1, 2.10 and 4 (D7); Review A R4, R7, R14 and O5
