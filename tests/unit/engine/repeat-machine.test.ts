import { describe, expect, it } from "vitest";
import {
  initialRepeatState, repeatReducer, type RepeatEvent, type RepeatState,
} from "@/engine/repeat-machine";
import { repeatResult, speech, wav } from "./fixtures";

const run = (state: RepeatState, ...events: RepeatEvent[]) => events.reduce(repeatReducer, state);
const scoring: RepeatState = { status: "scoring", attemptId: "a1", wav, attempts: [] };
const saving: RepeatState = { status: "saving", attemptId: "a1", wav, speech, attempts: [] };

describe("repeatReducer", () => {
  it("ready -RECORD-> recording -RECORDED-> scoring -SCORED-> saving -RESULT (not passed)-> ready with one attempt that keeps its wav", () => {
    const result = repeatResult(false);
    const state = run(
      initialRepeatState,
      { type: "RECORD", attemptId: "a1" }, { type: "RECORDED", wav },
      { type: "SCORED", speech }, { type: "RESULT", result },
    );
    expect(state).toEqual({ status: "ready", attempts: [{ result, wav }] });
  });

  it("RESULT with passed -> passed, and RECORD is then ignored", () => {
    const result = repeatResult(true);
    const passed = repeatReducer(saving, { type: "RESULT", result });
    expect(passed).toEqual({ status: "passed", attempts: [{ result, wav }] });
    expect(repeatReducer(passed, { type: "RECORD", attemptId: "a2" })).toBe(passed);
  });

  it("recording -TOO_SHORT-> ready with notice too-short and no attempt added", () => {
    const state = run(initialRepeatState, { type: "RECORD", attemptId: "a1" }, { type: "TOO_SHORT" });
    expect(state).toEqual({ status: "ready", notice: "too-short", attempts: [] });
  });

  it("FAILED in scoring -> error stage scoring; RETRY -> scoring with the same wav and attemptId", () => {
    const error = repeatReducer(scoring, { type: "FAILED", message: "x" });
    expect(error).toEqual({ status: "error", stage: "scoring", attemptId: "a1", wav, message: "x", attempts: [] });
    expect(repeatReducer(error, { type: "RETRY" })).toEqual(scoring);
  });

  it("FAILED in saving -> error stage saving keeps speech; RETRY -> saving with the same speech", () => {
    const error = repeatReducer(saving, { type: "FAILED", message: "x" });
    expect(error).toMatchObject({ status: "error", stage: "saving", speech, wav });
    expect(repeatReducer(error, { type: "RETRY" })).toEqual(saving);
  });

  it("RESULT for a different attemptId is ignored", () => {
    const late = { ...repeatResult(true), attemptId: "other" };
    expect(repeatReducer(saving, { type: "RESULT", result: late })).toBe(saving);
  });

  it("BLOCKED from scoring -> blocked, attempts kept, RETRY ignored", () => {
    const attempts = [{ result: repeatResult(false), wav }];
    const blocked = repeatReducer({ ...scoring, attempts }, {
      type: "BLOCKED", reason: "spend-cap", resetsAt: null,
    });
    expect(blocked).toEqual({ status: "blocked", reason: "spend-cap", resetsAt: null, attempts });
    expect(repeatReducer(blocked, { type: "RETRY" })).toBe(blocked);
  });
});
