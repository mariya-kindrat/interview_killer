# 0007: Mock pronunciation scored live in the browser

Status: Accepted (2026-12-04, Mariya). Updated 2026-12-04 (Mariya): end-of-call transcript upload starts the report (Review A R3); recordings per 0011 (O2); Azure S0 tier (R13).

## Context

The spec scored the mock call after it ended, from an uploaded recording. That does not fit Vercel Hobby: functions stop at 300 s, the Node SDK needs PCM (no GStreamer on Vercel), and fast or batch transcription has no pronunciation assessment. Voice recordings are personal data.

## Options

- (a) Azure continuous unscripted scoring in the browser on her microphone track, during the call.
- (b) Record, upload, then a chunked background job per turn after the call.

## Decision

(a).

- Azure Speech runs on a paid-tier **S0** resource (F0 allows only 1 concurrent request).
- The same `SpeechScorer` as drills runs in continuous unscripted mode on the same `MediaStream` the call uses. Results arrive per utterance with offsets.
- The Azure token is refreshed about every 9 minutes (it lasts 10). Echo cancellation is on; headphones are recommended.
- The server never sees the conversation (no sideband, 0009), so the interviewer captions and her scored utterances exist only in the browser. When the call ends, the browser posts them to `POST /api/mock/[id]/transcript`: interviewer caption items plus utterance scores with offsets, Zod-validated, ownership-checked, idempotent (a repeat upload is a no-op).
- That upload, not `/end`, starts the report job: one Claude call (0002) in a Vercel Workflow. `MockReport.status` is `pending | ready | failed`; the UI polls; failure reasons are `no-transcript` (nothing arrived within the grace period; no Retry) and `generation-failed` (Retry offered).
- After the deadline hangup, the deadline Workflow waits a transcript grace period (config, a few minutes) for the upload. If none arrives (for example, the tab was closed), it sets `MockReport.status = failed` with reason `no-transcript`.
- The transcript is client-reported. That is acceptable: the report only affects the caller. How utterances map onto mock `Turn` and `Attempt` rows is defined in the Phase 4 plan.
- Recordings (0011): only Mariya's mock call recording is stored, compressed (Opus via MediaRecorder), 30 days with automatic deletion. Visitor recordings (drill and mock) are never stored.
- A short privacy notice is shown before anyone's first recording, and consent is saved.

## Consequences

- No long jobs, no upload or decode for scoring; scores are ready when the call ends.
- Costs the whole call duration (about $1.30 per call hour), not only her speaking time.
- Spike confirms streaming latency and echo behavior with the live model playing.

## Sources

- Review sections 2.2 and 2.8; Review A R1, R3, R13
- https://learn.microsoft.com/en-us/azure/ai-services/speech-service/how-to-pronunciation-assessment
- https://vercel.com/docs/functions/limitations
- https://vercel.com/docs/vercel-blob/vercel-signed-urls
