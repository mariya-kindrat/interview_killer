# 0006: Drill interviewer voice, Azure HD neural voices

Status: Accepted (2026-12-04, Mariya). Updated 2026-12-04 (Mariya): question audio is cached lazily on first play (O2, Review A R1). Updated 2026-12-07 (Mariya): voice shortlist and no SSML pacing, from spike item 4.

## Context

The spec planned Azure voices with speaking styles for temperament. Styles exist mostly on older en-US voices (Jenny, Guy, Aria, Davis, ...); "unfriendly" sounds cartoonish for a tough interviewer. The newer HD voices list no explicit styles and adapt tone on their own. `/api/tts` as written would accept arbitrary text, a free TTS proxy.

## Options

- (a) Azure HD voices; temperament through wording and SSML pacing.
- (b) Azure style voices.
- (c) ElevenLabs (most realistic, another vendor and key).
- (d) OpenAI realtime model as TTS (same voice as the mock, a realtime session per utterance).

## Decision

(a). Pick voices for realism. Temperament comes from Claude's wording, not speaking styles (SSML pacing was tested and dropped, see Consequences).

- `/api/tts` takes typed references only: `{ kind: "question", questionId }`, `{ kind: "feedback", attemptId }`, `{ kind: "repeat-target", attemptId }`, `{ kind: "report-sentence", sessionId, index }`, `{ kind: "sample", voiceId }`. The server checks ownership and builds the text.
- Question audio is synthesized on first play, then cached in private Blob per question version and voice (later plays have no start-of-turn latency). The bank is never synthesized in bulk, which keeps Blob uploads under the Hobby limit (0011).
- Voices live in server config: `{ id, label, azureVoice, liveVoice }`, so each persona maps to the closest voice in both modes.

## Consequences

- One speech vendor; about $2-4/month.
- Drill and mock voices differ; revisit (d) if that bothers Mariya.
- The spike (0008) produces the HD voice shortlist.
- Spike item 4 (2026-12-07, `docs/reviews/2026-12-05-provider-spike.md`): shortlist `en-US-Andrew`, `en-US-Ava3`, `en-US-Aria`, `en-US-Steffan` (all `:DragonHDLatestNeural`), picked by ear. `<prosody rate>` works on HD voices despite the docs, but HD output length varies 8 to 20% run to run, and Mariya heard no difference from ±8% rate or sentence pauses. So temperament comes from wording only; no SSML pacing until Phase 3 listening shows a need. HD first byte 0.35 to 0.65 s: `/api/tts` streams the audio.

## Sources

- Review section 2.3
- https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support?tabs=tts
- https://techcommunity.microsoft.com/blog/azure-ai-foundry-blog/azure-speech-%E2%80%93-neural-hd-text-to-speech-recent-voice-updates/4505380
