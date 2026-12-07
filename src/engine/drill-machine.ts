import type { AnswerResult, BlockReason, ScoredSpeech } from "@/domain/types";

export type DrillState =
  | { status: "idle" }
  | { status: "asking" }
  | { status: "ready"; notice?: "too-short" }
  | { status: "blocked"; reason: BlockReason; resetsAt: string | null }
  | { status: "recording"; attemptId: string }
  | { status: "scoring"; attemptId: string; wav: Blob }
  | { status: "thinking"; attemptId: string; wav: Blob; speech: ScoredSpeech }
  | { status: "feedback"; result: AnswerResult; wav: Blob }
  | { status: "error"; stage: "scoring"; attemptId: string; wav: Blob; message: string }
  | {
      status: "error";
      stage: "feedback";
      attemptId: string;
      wav: Blob;
      speech: ScoredSpeech;
      message: string;
    };

export type DrillEvent =
  | { type: "ASK" }
  | { type: "ASKED" }
  | { type: "SPEAK_FAILED" }
  | { type: "BLOCKED"; reason: BlockReason; resetsAt: string | null }
  | { type: "RECORD"; attemptId: string }
  | { type: "RECORDED"; wav: Blob }
  | { type: "TOO_SHORT" }
  | { type: "SCORED"; speech: ScoredSpeech }
  | { type: "FEEDBACK"; result: AnswerResult }
  | { type: "FAILED"; message: string }
  | { type: "RETRY" }
  | { type: "AGAIN" }
  | { type: "RESET" };

const BLOCKABLE = new Set<DrillState["status"]>([
  "asking", "ready", "recording", "scoring", "thinking", "error",
]);

function fail(state: DrillState, message: string): DrillState {
  if (state.status === "scoring") {
    return { status: "error", stage: "scoring", attemptId: state.attemptId, wav: state.wav, message };
  }
  if (state.status === "thinking") {
    const { attemptId, wav, speech } = state;
    return { status: "error", stage: "feedback", attemptId, wav, speech, message };
  }
  return state;
}

function retry(state: DrillState): DrillState {
  if (state.status !== "error") return state;
  if (state.stage === "scoring") {
    return { status: "scoring", attemptId: state.attemptId, wav: state.wav };
  }
  return { status: "thinking", attemptId: state.attemptId, wav: state.wav, speech: state.speech };
}

/** Turn logic of one drill question. Invalid events return the same state object. */
export function drillReducer(state: DrillState, event: DrillEvent): DrillState {
  switch (event.type) {
    case "RESET":
      return { status: "idle" };
    case "BLOCKED":
      return BLOCKABLE.has(state.status)
        ? { status: "blocked", reason: event.reason, resetsAt: event.resetsAt }
        : state;
    case "ASK":
      return state.status === "idle" ? { status: "asking" } : state;
    case "ASKED":
    case "SPEAK_FAILED":
      return state.status === "asking" ? { status: "ready" } : state;
    case "RECORD":
      return state.status === "ready" ? { status: "recording", attemptId: event.attemptId } : state;
    case "RECORDED":
      return state.status === "recording"
        ? { status: "scoring", attemptId: state.attemptId, wav: event.wav }
        : state;
    case "TOO_SHORT":
      return state.status === "recording" ? { status: "ready", notice: "too-short" } : state;
    case "SCORED":
      return state.status === "scoring"
        ? { status: "thinking", attemptId: state.attemptId, wav: state.wav, speech: event.speech }
        : state;
    case "FEEDBACK":
      return state.status === "thinking" && event.result.attemptId === state.attemptId
        ? { status: "feedback", result: event.result, wav: state.wav }
        : state;
    case "FAILED":
      return fail(state, event.message);
    case "RETRY":
      return retry(state);
    case "AGAIN":
      return state.status === "feedback" ? { status: "ready" } : state;
  }
}
