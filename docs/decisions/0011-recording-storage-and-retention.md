# 0011: Recording storage and retention

Status: Accepted (2026-12-04, Mariya, O2 in Review A)

## Context

Earlier docs kept a WAV of every answer for Mariya (0010) and her full mock recording (0007), for 30 days. Vercel Blob on Hobby includes 1 GB of storage and 2,000 uploads a month; when a limit is passed, Blob is locked for 30 days, which would also break cached question audio (0006).

At her expected use, WAV (1.92 MB per minute) means about 880 MB of drill audio plus 460 MB of mock audio held at any time, and more than 2,000 uploads in the first month (300 answers, about 900 repeats, plus question audio).

## Options

- (a) Store only her mock call recordings, compressed. Drill and repeat answers keep transcript and scores, no audio. Fits the free Blob tier.
- (b) Store drill audio too. Needs Vercel Pro ($20/month) or another store.

## Decision

(a).

- **Drill and repeat answers:** replayable right away in the browser from the local WAV buffer during practice (0010). Never uploaded or stored.
- **Mariya's mock calls:** recorded with MediaRecorder `audio/webm;codecs=opus` on the same `MediaStream` the call uses (about 0.5 MB per minute), uploaded once per call straight to private Blob with a presigned client upload (larger than the 4.5 MB request limit). The pathname is stored on the mock `PracticeSession`.
- **Retention:** 30 days, then deleted automatically. Use Blob's object TTL if current docs confirm it (Review A cites `setTtl`; verify in the Phase 4 plan); otherwise the existing daily cron deletes recordings past `recordingDeleteAfter`.
- **Question audio:** synthesized and cached on first play, never for the whole bank (0006).
- **Visitors:** no recording is ever stored, in any mode.
- Phase 5 checklist: check Blob storage and upload usage against the Hobby limits.

## Consequences

- About 120 MB and a few dozen uploads a month (8 mock calls of 30 minutes plus question audio): well inside Hobby.
- She cannot replay an old drill answer later; its transcript, scores and feedback carry the value.
- Mock recording adds one MediaRecorder and one upload to Phase 4; scoring still uses raw PCM (0010).

## Sources

- Review A `docs/reviews/2026-12-04-review-a-spec-decisions.md`, R1 and O2
- https://vercel.com/docs/vercel-blob/usage-and-pricing
- https://vercel.com/docs/vercel-blob/vercel-signed-urls
