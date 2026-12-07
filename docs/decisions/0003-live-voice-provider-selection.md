# 0003: Live voice provider selection

Status: Accepted (2026-12-04, Mariya). Updated 2026-12-07 (Mariya): GPT-Live-1.1 picked after the spike listening test (0008 item 3).

## Context

The spec named OpenAI realtime "mini". `gpt-realtime-mini` and `gpt-realtime` shut down on 2027-01-20, before Phase 4 is likely to ship. A real-interview feel is Mariya's top priority, and cost is a safety net, not a design driver (owner guidance, 2026-12-04).

## Options

| | gpt-realtime-2.1-mini | GPT-Live-1.1 | Gemini Live |
|---|---|---|---|
| Duplex | half-duplex, barge-in | full duplex ("can listen while speaking") | half-duplex |
| Price | token-based; measured about $2.6/h on a 4-minute call (upper bound), rising with length | $0.05/min active, $0.02/min paused; measured $3.0/h | cheapest, but free tier trains on data |
| Session | 60 min | 2 h (`expires_at`, measured) | about 15 min, needs resumption |
| Control | full turn and instruction control, sideband | server-created session, shorter prompt | session config, tools |

## Decision

**`gpt-live-1.1` for the mock interview.** Not Gemini Live.

The 2026-12-04 rule was: pick after a listening test, lean GPT-Live if it follows the interview plan and persona well. In the test (spike review, section 3) both models kept the plan order. Only GPT-Live played the tough persona as specified: precise follow-ups, no praise, it waited for answers. It also turned faster (about 0.2 s against 0.7 s) and handled barge-in without false triggers. Mariya: "it was pretty real. no issues". One run per model on the same script.

Criteria, in order: follows the question plan and persona; natural turn-taking and interruption; voice quality; server control (create, close, deadline, see 0009); latency; cost per hour.

`LiveTransport` stays provider-neutral. The UI offers a neutral tier (`standard` | `premium`) instead of `mini` | `full`; each tier maps to a provider model in server config. Visitors get `standard` only.

## Consequences

- Neither model cuts off a rambling answer (GPT-Live only backchannels), so the UI does not promise interruptions (spec section 7).
- GPT-Live sends no speech start, stop or truncation events, only timestamped transcript deltas. The mock UI infers its turn state (Speaking, Listening) from transcript deltas and remote audio.
- `LiveTransport` for GPT-Live: create with JSON `POST /v1/live/sessions` (`session.id` in the body), opener as a developer message in `session.input`, REST hangup (`200`, `404` when repeated; 0009 holds). The browser gets no `session.closed` after a server hangup, so final usage comes from the server side.
- Open: the tier mapping (`standard` | `premium`). With equal cost, realtime-2.1-mini as `standard` is no longer an obvious fit; decide before Phase 4.
- Deprecated models (`gpt-realtime-mini`, `gpt-realtime`, OpenAI TTS models shutting down 2027-01-06) are not planned anywhere.
- The result is recorded in `docs/reviews/<date>-provider-spike.md`, and this record is updated with the pick.

## Sources

- Review sections 2.4 and 4 (D2)
- https://developers.openai.com/api/docs/models/gpt-realtime-2.1-mini
- https://developers.openai.com/api/docs/deprecations
- https://developers.openai.com/api/docs/guides/live , https://developers.openai.com/api/docs/models/gpt-live-1.1
- https://aistudio.google.com/docs/pricing
- Spike results: `docs/reviews/2026-12-05-provider-spike.md`, sections 2 and 3
- https://developers.openai.com/api/reference/resources/live/ , https://developers.openai.com/api/docs/pricing
