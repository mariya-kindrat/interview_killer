# 0009: Server-controlled live calls

Status: Accepted via review approval (2026-12-04, Mariya). Updated 2026-12-04 (Mariya): calls close with the REST hangup, no sideband in v1; the transcript upload starts the report; reservation includes the grace period (Review A R3, R4, R11, R14, R15). Updated 2026-12-07 (Mariya): GPT-Live endpoints confirmed by the spike.

## Context

The spec gave the browser a short-lived client secret and timed the call in the browser. A client secret can open several sessions until it expires, and a session can then run up to 60 minutes, so neither the visitor limit nor the spend cap can be enforced. A community report says the sideband fails for calls created with ephemeral keys. OpenAI documents `POST /v1/realtime/calls/{call_id}/hangup`, which ends an active call over SIP or WebRTC.

## Options

- (a) Client secret in the browser, browser timer (spec v3).
- (b) OpenAI's unified interface: the server exchanges SDP with its API key, owns the call and closes it at a deadline.

## Decision

(b).

- The browser posts its SDP offer and config to `/api/realtime/calls`. The server checks auth, limits and spend, reserves the maximum cost for `limit + grace` minutes (0004), builds the question plan from sets the user may read (never from a client-sent plan), and posts SDP plus session config (persona, plan, voice) to `POST /v1/realtime/calls` with its API key.
- It stores `callId` and `endsAt`, and returns `{ sessionId, sdpAnswer, endsAt }`. No secret reaches the browser.
- It starts a Vercel Workflow: `sleep(limit + grace)`, then hang up with the API key (`POST /v1/realtime/calls/{call_id}/hangup`; a 404 means "already ended"), settle the cost from duration x the configured rate, then wait a transcript grace period (config, a few minutes) for the transcript upload (0007); if none arrives, `MockReport.status = failed`, reason `no-transcript`. Workflow sleeps use no compute; no long function runs.
- "End call" posts to `/api/realtime/calls/[id]/end`; the server hangs up the same way (404 = already ended) and records the end reason. It does not start the report: `POST /api/mock/[id]/transcript` does (0007).
- No sideband in v1: the server does not watch the call. One moving part less.
- The browser timer shows `endsAt` from the server; the call screen ends on the server's close (`ended`, reason `time-up` | `user-ended` | `server-ended` | `error`).
- GPT-Live-1.1 was picked (0003). The spike confirmed the same shape with its endpoints: create with JSON `POST /v1/live/sessions` carrying the SDP offer (`session.id` and the SDP answer in the response body), close with `POST /v1/live/sessions/{id}/hangup` (`200`; `404` when repeated, so 404 still means "already ended"). The browser receives no `session.closed` after a server hangup; it ends the call screen when the data channel closes.

## Consequences

- Server-authoritative limits and spend for live calls.
- `LiveTransport`: `startCall({ sdpOffer, config }) -> { callId, sdpAnswer, endsAt }`, `endCall(callId)`.
- The spike must prove that the REST hangup ends the WebRTC call and that a repeated hangup returns 404, and confirm where `call_id` comes from in the create response.

## Sources

- Review section 2.4; Review A R3, R4, R14, R15
- https://developers.openai.com/api/reference/resources/realtime/subresources/calls/methods/hangup
- https://developers.openai.com/api/docs/guides/voice-webrtc
- https://developers.openai.com/api/docs/guides/voice-server-controls
- https://developers.openai.com/api/reference/resources/realtime/subresources/client_secrets/methods/create
- https://community.openai.com/t/ephemeral-keys-trigger-realtime-sideband-404-errors/1396002
- https://vercel.com/docs/workflows
