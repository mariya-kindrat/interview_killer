# 0003: Live voice provider selection

Status: Accepted (2026-12-04, Mariya). The provider itself is picked from the spike results (0008).

## Context

The spec named OpenAI realtime "mini". `gpt-realtime-mini` and `gpt-realtime` shut down on 2027-01-20, before Phase 4 is likely to ship. A real-interview feel is Mariya's top priority, and cost is a safety net, not a design driver (owner guidance, 2026-12-04).

## Options

| | gpt-realtime-2.1-mini | GPT-Live-1.1 | Gemini Live |
|---|---|---|---|
| Duplex | half-duplex, barge-in | full duplex ("can listen while speaking") | half-duplex |
| Price | token-based, about $1.5-2.5/h (estimate) | $0.05/min active, flat | cheapest, but free tier trains on data |
| Session | 60 min | not documented on the pages read | about 15 min, needs resumption |
| Control | full turn and instruction control, sideband | server-created session, shorter prompt | session config, tools |

## Decision

Pick between `gpt-realtime-2.1-mini` and `GPT-Live-1.1` after a listening test in the provider spike. Not Gemini Live. Lean GPT-Live if it follows the interview plan and persona well; otherwise realtime-2.1-mini.

Criteria, in order: follows the question plan and persona; natural turn-taking and interruption; voice quality; server control (create, close, deadline, see 0009); latency; cost per hour.

`LiveTransport` stays provider-neutral. The UI offers a neutral tier (`standard` | `premium`) instead of `mini` | `full`; each tier maps to a provider model in server config. Visitors get `standard` only.

## Consequences

- Deprecated models (`gpt-realtime-mini`, `gpt-realtime`, OpenAI TTS models shutting down 2027-01-06) are not planned anywhere.
- The result is recorded in `docs/reviews/<date>-provider-spike.md`, and this record is updated with the pick.

## Sources

- Review sections 2.4 and 4 (D2)
- https://developers.openai.com/api/docs/models/gpt-realtime-2.1-mini
- https://developers.openai.com/api/docs/deprecations
- https://developers.openai.com/api/docs/guides/live , https://developers.openai.com/api/docs/models/gpt-live-1.1
- https://aistudio.google.com/docs/pricing
