import { describe, expect, it } from "vitest";
import { drillReducer, type DrillEvent, type DrillState } from "@/engine/drill-machine";
import { answerResult, speech, wav } from "./fixtures";

const run = (state: DrillState, ...events: DrillEvent[]) => events.reduce(drillReducer, state);
const idle: DrillState = { status: "idle" };
const ready: DrillState = { status: "ready" };
const scoring: DrillState = { status: "scoring", attemptId: "a1", wav };
const thinking: DrillState = { status: "thinking", attemptId: "a1", wav, speech };
const blockedEvent: DrillEvent = { type: "BLOCKED", reason: "daily-quota", resetsAt: "2026-12-08T00:00:00.000Z" };

describe("drillReducer", () => {
  it("idle -ASK-> asking -ASKED-> ready -RECORD-> recording -RECORDED-> scoring -SCORED-> thinking -FEEDBACK-> feedback, and feedback keeps the wav", () => {
    const states: DrillState[] = [idle];
    const events: DrillEvent[] = [
      { type: "ASK" }, { type: "ASKED" }, { type: "RECORD", attemptId: "a1" },
      { type: "RECORDED", wav }, { type: "SCORED", speech }, { type: "FEEDBACK", result: answerResult },
    ];
    for (const event of events) states.push(drillReducer(states[states.length - 1], event));
    expect(states.map((s) => s.status)).toEqual(
      ["idle", "asking", "ready", "recording", "scoring", "thinking", "feedback"],
    );
    expect(states.at(-1)).toEqual({ status: "feedback", result: answerResult, wav });
  });

  it("asking -SPEAK_FAILED-> ready", () => {
    expect(run({ status: "asking" }, { type: "SPEAK_FAILED" })).toEqual({ status: "ready" });
  });

  it("ready -BLOCKED-> blocked with reason and resetsAt, and RECORD is ignored", () => {
    const blocked = run(ready, blockedEvent);
    expect(blocked).toEqual({ status: "blocked", reason: "daily-quota", resetsAt: "2026-12-08T00:00:00.000Z" });
    expect(drillReducer(blocked, { type: "RECORD", attemptId: "a2" })).toBe(blocked);
  });

  it("BLOCKED during thinking goes to blocked and RETRY is ignored", () => {
    const blocked = run(thinking, blockedEvent);
    expect(blocked).toEqual({ status: "blocked", reason: "daily-quota", resetsAt: "2026-12-08T00:00:00.000Z" });
    expect(drillReducer(blocked, { type: "RETRY" })).toBe(blocked);
  });

  it("recording -TOO_SHORT-> ready with notice too-short, and the next RECORD clears it", () => {
    const short = run({ status: "recording", attemptId: "a1" }, { type: "TOO_SHORT" });
    expect(short).toEqual({ status: "ready", notice: "too-short" });
    expect(drillReducer(short, { type: "RECORD", attemptId: "a2" })).toEqual({ status: "recording", attemptId: "a2" });
  });

  it("FAILED in scoring -> error stage scoring keeps wav", () => {
    expect(drillReducer(scoring, { type: "FAILED", message: "boom" })).toEqual({
      status: "error", stage: "scoring", attemptId: "a1", wav, message: "boom",
    });
  });

  it("FAILED in thinking -> error stage feedback keeps speech and wav", () => {
    expect(drillReducer(thinking, { type: "FAILED", message: "boom" })).toEqual({
      status: "error", stage: "feedback", attemptId: "a1", wav, speech, message: "boom",
    });
  });

  it("RETRY from a scoring error -> scoring with the same wav and attemptId", () => {
    expect(run(scoring, { type: "FAILED", message: "x" }, { type: "RETRY" })).toEqual(scoring);
  });

  it("RETRY from a feedback error -> thinking with the same speech and attemptId", () => {
    expect(run(thinking, { type: "FAILED", message: "x" }, { type: "RETRY" })).toEqual(thinking);
  });

  it("feedback -AGAIN-> ready", () => {
    expect(run({ status: "feedback", result: answerResult, wav }, { type: "AGAIN" })).toEqual({ status: "ready" });
  });

  it("RESET from feedback and from error -> idle", () => {
    const feedback: DrillState = { status: "feedback", result: answerResult, wav };
    const error = run(scoring, { type: "FAILED", message: "x" });
    expect(drillReducer(feedback, { type: "RESET" })).toEqual(idle);
    expect(drillReducer(error, { type: "RESET" })).toEqual(idle);
  });

  it("FEEDBACK for a different attemptId is ignored", () => {
    const late = { ...answerResult, attemptId: "other" };
    expect(drillReducer(thinking, { type: "FEEDBACK", result: late })).toBe(thinking);
  });

  it("RECORD in feedback is ignored", () => {
    const feedback: DrillState = { status: "feedback", result: answerResult, wav };
    expect(drillReducer(feedback, { type: "RECORD", attemptId: "a2" })).toBe(feedback);
  });

  it("FAILED where no stage exists returns the same state", () => {
    expect(drillReducer(ready, { type: "FAILED", message: "x" })).toBe(ready);
  });
});
