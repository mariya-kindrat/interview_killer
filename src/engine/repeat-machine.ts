import type { BlockReason, RepeatResult, ScoredSpeech } from "@/domain/types";

/** One scored attempt; the WAV is for replay only and is never stored (O2). */
export type RepeatAttempt = { result: RepeatResult; wav: Blob };

type Attempts = { attempts: RepeatAttempt[] };

export type RepeatState = Attempts &
  (
    | { status: "ready"; notice?: "too-short" }
    | { status: "recording"; attemptId: string }
    | { status: "scoring"; attemptId: string; wav: Blob }
    | { status: "saving"; attemptId: string; wav: Blob; speech: ScoredSpeech }
    | { status: "passed" }
    | { status: "blocked"; reason: BlockReason; resetsAt: string | null }
    | { status: "error"; stage: "scoring"; attemptId: string; wav: Blob; message: string }
    | {
        status: "error";
        stage: "saving";
        attemptId: string;
        wav: Blob;
        speech: ScoredSpeech;
        message: string;
      }
  );

export type RepeatEvent =
  | { type: "RECORD"; attemptId: string }
  | { type: "RECORDED"; wav: Blob }
  | { type: "TOO_SHORT" }
  | { type: "SCORED"; speech: ScoredSpeech }
  | { type: "RESULT"; result: RepeatResult }
  | { type: "FAILED"; message: string }
  | { type: "RETRY" }
  | { type: "BLOCKED"; reason: BlockReason; resetsAt: string | null };

export const initialRepeatState: RepeatState = { status: "ready", attempts: [] };

const BLOCKABLE = new Set<RepeatState["status"]>([
  "ready", "recording", "scoring", "saving", "error",
]);

function fail(state: RepeatState, message: string): RepeatState {
  const { attempts } = state;
  if (state.status === "scoring") {
    return { status: "error", stage: "scoring", attemptId: state.attemptId, wav: state.wav, message, attempts };
  }
  if (state.status === "saving") {
    const { attemptId, wav, speech } = state;
    return { status: "error", stage: "saving", attemptId, wav, speech, message, attempts };
  }
  return state;
}

function retry(state: RepeatState): RepeatState {
  if (state.status !== "error") return state;
  const { attempts, attemptId, wav } = state;
  if (state.stage === "scoring") return { status: "scoring", attemptId, wav, attempts };
  return { status: "saving", attemptId, wav, speech: state.speech, attempts };
}

function finish(state: RepeatState, result: RepeatResult): RepeatState {
  if (state.status !== "saving" || result.attemptId !== state.attemptId) return state;
  const attempts = [...state.attempts, { result, wav: state.wav }];
  return result.passed ? { status: "passed", attempts } : { status: "ready", attempts };
}

/** Turn logic of the sentence repeat loop. Invalid events return the same state object. */
export function repeatReducer(state: RepeatState, event: RepeatEvent): RepeatState {
  const { attempts } = state;
  switch (event.type) {
    case "BLOCKED":
      return BLOCKABLE.has(state.status)
        ? { status: "blocked", reason: event.reason, resetsAt: event.resetsAt, attempts }
        : state;
    case "RECORD":
      return state.status === "ready"
        ? { status: "recording", attemptId: event.attemptId, attempts }
        : state;
    case "RECORDED":
      return state.status === "recording"
        ? { status: "scoring", attemptId: state.attemptId, wav: event.wav, attempts }
        : state;
    case "TOO_SHORT":
      return state.status === "recording" ? { status: "ready", notice: "too-short", attempts } : state;
    case "SCORED":
      return state.status === "scoring"
        ? { status: "saving", attemptId: state.attemptId, wav: state.wav, speech: event.speech, attempts }
        : state;
    case "RESULT":
      return finish(state, event.result);
    case "FAILED":
      return fail(state, event.message);
    case "RETRY":
      return retry(state);
  }
}
