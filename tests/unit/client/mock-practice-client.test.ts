import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LimitReachedError } from "@/client/practice-client";
import type { PracticeClient, ScoringMode } from "@/client/practice-client";
import { createMockPracticeClient } from "@/client/mock/mock-practice-client";
import type { MockScenario } from "@/client/mock/mock-scenario";
import { createMockStore } from "@/client/mock/mock-store";
import { FeedbackSchema, RepeatResultSchema, ScoredSpeechSchema } from "@/domain/schemas";
import type { PronunciationScore, SpeakRequest } from "@/domain/types";
import { isRepeatPassed } from "@/engine/repeat";
import { demoSet } from "@/client/mock/demo-set";

const persona = { voiceId: "v", temperament: "neutral" } as const;
const unscripted: ScoringMode = { kind: "unscripted" };
const scripted: ScoringMode = { kind: "scripted", referenceText: "Closures keep access to outer variables." };
const questionId = demoSet.parts[0].topics[0].questions[0].id;
const frame = new Int16Array(1600);

function make(scenario: MockScenario = "default", pageSize?: number): PracticeClient {
  return createMockPracticeClient({ delayMs: 0, scenario, store: createMockStore(), pageSize });
}

async function record(client: PracticeClient, mode: ScoringMode, frames = 30) {
  const session = await client.beginScoring({ mode });
  for (let i = 0; i < frames; i++) session.write(frame);
  return session.stop();
}

function turn(score: PronunciationScore, attemptId = "a1") {
  return { sessionId: "s1", attemptId, questionId, questionVersion: 1, transcript: "my answer", score };
}

describe("mock practice client", () => {
  it("startSession returns a session id", async () => {
    const { sessionId } = await make().startSession({ mode: "drill", persona });
    expect(sessionId.length).toBeGreaterThan(0);
  });

  it("beginScoring then stop resolves a ScoredSpeech that parses", async () => {
    const speech = await record(make(), unscripted);
    expect(ScoredSpeechSchema.safeParse(speech).success).toBe(true);
    expect(speech.durationSec).toBeCloseTo(3);
  });

  it("unscripted scoring returns completeness null", async () => {
    const speech = await record(make(), unscripted);
    expect(speech.score.mode).toBe("unscripted");
    expect(speech.score.completeness).toBeNull();
  });

  it("submitTurn resolves Feedback that parses", async () => {
    const client = make();
    const { score } = await record(client, unscripted);
    expect(FeedbackSchema.safeParse(await client.submitTurn(turn(score))).success).toBe(true);
  });

  it("submitTurn twice with the same attemptId returns the same feedback", async () => {
    const client = make();
    const { score } = await record(client, unscripted);
    const first = await client.submitTurn(turn(score));
    const second = await client.submitTurn(turn({ ...score, accuracy: 10 }));
    expect(second).toEqual(first);
  });

  it("fail-scoring rejects stop but scoreRecording succeeds", async () => {
    const client = make("fail-scoring");
    const session = await client.beginScoring({ mode: unscripted });
    await expect(session.stop()).rejects.toThrow(Error);
    const speech = await client.scoreRecording({ wav: new Blob([new Uint8Array(64000)]), mode: unscripted });
    expect(ScoredSpeechSchema.safeParse(speech).success).toBe(true);
  });

  it("fail-feedback rejects only the first submitTurn", async () => {
    const client = make("fail-feedback");
    const { score } = await record(client, unscripted);
    await expect(client.submitTurn(turn(score))).rejects.toThrow(Error);
    await expect(client.submitTurn(turn(score))).resolves.toBeDefined();
  });

  it("submitRepeat passes on the third attempt, and passed equals isRepeatPassed of its score", async () => {
    const client = make();
    const passed: boolean[] = [];
    for (const n of [1, 2, 3]) {
      const { score, transcript } = await record(client, scripted);
      const target = { text: scripted.referenceText, source: { kind: "attempt", attemptId: "a1" } } as const;
      const result = await client.submitRepeat({ sessionId: "s1", attemptId: `r${n}`, target, transcript, score });
      expect(RepeatResultSchema.safeParse(result).success).toBe(true);
      expect(result.attemptId).toBe(`r${n}`);
      expect(result.passed).toBe(isRepeatPassed(score));
      passed.push(result.passed);
    }
    expect(passed).toEqual([false, false, true]);
  });

  it("getLimits in daily-quota blocks drill and mock with a reset time", async () => {
    const limits = await make("daily-quota").getLimits();
    expect(limits.drill.blocked).toBe("daily-quota");
    expect(limits.mock.blocked).toBe("daily-quota");
    expect(limits.drill.resetsAt).not.toBeNull();
    expect(limits.mock.resetsAt).not.toBeNull();
  });

  it("getLimits in visitor offers only 3 minutes and standard", async () => {
    const { drill, mock } = await make("visitor").getLimits();
    expect(drill.scoringLeftToday).toBe(6);
    expect(mock.minutes).toEqual([3]);
    expect(mock.tiers).toEqual(["standard"]);
  });

  it("getLimits in mock-quota blocks mock but not drill and offers no minutes", async () => {
    const { drill, mock } = await make("mock-quota").getLimits();
    expect(drill.blocked).toBeNull();
    expect(mock.blocked).toBe("daily-quota");
    expect(mock.minutes).toEqual([]);
  });

  it("getLimits in spend-cap and demo-budget reset on the first of next month", async () => {
    for (const scenario of ["spend-cap", "demo-budget"] as const) {
      const limits = await make(scenario).getLimits();
      expect(limits.drill.blocked).toBe(scenario);
      expect(limits.drill.resetsAt).toMatch(/-01T00:00:00\.000Z$/);
    }
  });

  it("visitor drill.scoringLeftToday drops by one for an answer and by one for a repeat attempt", async () => {
    const client = make("visitor");
    await record(client, unscripted);
    expect((await client.getLimits()).drill.scoringLeftToday).toBe(5);
    await record(client, scripted);
    expect((await client.getLimits()).drill.scoringLeftToday).toBe(4);
  });

  it("beginScoring with no scoring left throws LimitReachedError with reason daily-quota", async () => {
    const client = make("visitor");
    for (let i = 0; i < 6; i++) await client.scoreRecording({ wav: new Blob(["x"]), mode: unscripted });
    const error = await client.beginScoring({ mode: unscripted }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(LimitReachedError);
    expect((error as LimitReachedError).reason).toBe("daily-quota");
  });

  it("blocked-mid-turn submitTurn throws LimitReachedError", async () => {
    const client = make("blocked-mid-turn");
    const { score } = await record(client, unscripted);
    await expect(client.submitTurn(turn(score))).rejects.toBeInstanceOf(LimitReachedError);
  });

  it("paid calls throw LimitReachedError in a blocked scenario", async () => {
    const client = make("spend-cap");
    const error = await client.beginScoring({ mode: unscripted }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(LimitReachedError);
    expect((error as LimitReachedError).reason).toBe("spend-cap");
    expect((error as LimitReachedError).resetsAt).not.toBeNull();
    await expect(client.speak({ kind: "sample", voiceId: "v" }, persona)).rejects.toBeInstanceOf(LimitReachedError);
    await expect(client.getLimits()).resolves.toBeDefined();
  });

  describe("speak", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    });

    it("speak play resolves without speechSynthesis", async () => {
      vi.stubGlobal("speechSynthesis", undefined);
      const client = createMockPracticeClient({ delayMs: 500, scenario: "default", store: createMockStore() });
      const audio = await client.speak({ kind: "question", questionId }, persona);
      let done = false;
      const playing = audio.play().then(() => (done = true));
      await vi.advanceTimersByTimeAsync(499);
      expect(done).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await playing;
      expect(done).toBe(true);
    });

    it("speak resolves for every SpeakRequest kind", async () => {
      const client = make();
      const requests: SpeakRequest[] = [
        { kind: "question", questionId },
        { kind: "feedback", attemptId: "a1" },
        { kind: "repeat-target", attemptId: "a1" },
        { kind: "report-sentence", sessionId: "s1", index: 0 },
        { kind: "sample", voiceId: "v" },
      ];
      for (const request of requests) {
        const audio = await client.speak(request, persona);
        const playing = audio.play();
        await vi.runAllTimersAsync();
        await expect(playing).resolves.toBeUndefined();
      }
    });

    it("fail-speak rejects", async () => {
      await expect(make("fail-speak").speak({ kind: "sample", voiceId: "v" }, persona)).rejects.toThrow(Error);
    });
  });

  it("getQuestionStats reflects a submitted turn", async () => {
    const client = make();
    const { score } = await record(client, unscripted);
    const before = (await client.getQuestionStats(demoSet.id))[questionId];
    await client.submitTurn(turn({ ...score, accuracy: 99 }));
    const after = (await client.getQuestionStats(demoSet.id))[questionId];
    expect(after.attempts).toBe(before.attempts + 1);
    expect(after.bestAccuracy).toBe(99);
  });

  it("a repeat does not change getQuestionStats", async () => {
    const client = make();
    const { score } = await record(client, unscripted);
    await client.submitTurn(turn(score, "t1"));
    const before = await client.getQuestionStats(demoSet.id);
    const repeat = await record(client, scripted);
    const target = { text: scripted.referenceText, source: { kind: "attempt", attemptId: "t1" } } as const;
    await client.submitRepeat({ sessionId: "s1", attemptId: "r1", target, transcript: repeat.transcript, score: { ...repeat.score, accuracy: 100 } });
    const reportTarget = { text: "x", source: { kind: "report", sessionId: "seed-report-ready", index: 0 } } as const;
    await client.submitRepeat({ sessionId: "s1", attemptId: "r2", target: reportTarget, transcript: "x", score: repeat.score });
    expect(await client.getQuestionStats(demoSet.id)).toEqual(before);
    const attempts = await client.listAttempts(questionId);
    expect(attempts.items.some((a) => a.attemptId === "r1" && a.verdict === null)).toBe(true);
  });

  it("an exhausted visitor is shown as blocked up front, and the last answer still gets feedback", async () => {
    const client = make("visitor");
    for (let i = 0; i < 5; i++) await client.scoreRecording({ wav: new Blob(["x"]), mode: unscripted });
    const { score } = await record(client, unscripted);
    const { drill } = await client.getLimits();
    expect(drill.scoringLeftToday).toBe(0);
    expect(drill.blocked).toBe("daily-quota");
    expect(drill.resetsAt).not.toBeNull();
    await expect(client.submitTurn(turn(score))).resolves.toBeDefined();
    await expect(client.scoreRecording({ wav: new Blob(["x"]), mode: unscripted })).rejects.toBeInstanceOf(LimitReachedError);
  });

  it("spend-cap is the owner budget and mock-quota is visitor only", async () => {
    const cap = await make("spend-cap").getLimits();
    expect(cap.role).toBe("owner");
    expect(cap.drill.scoringLeftToday).toBeNull();
    const quota = await make("mock-quota").getLimits();
    expect(quota.role).toBe("visitor");
    expect(quota.drill.scoringLeftToday).toBe(6);
  });

  it("listAttempts pages with nextCursor", async () => {
    const client = make("default", 2);
    const { score } = await record(client, unscripted);
    for (const id of ["p1", "p2", "p3"]) await client.submitTurn(turn(score, id));
    const first = await client.listAttempts(questionId);
    expect(first.items).toHaveLength(2);
    expect(first.nextCursor).not.toBeNull();
    const second = await client.listAttempts(questionId, { cursor: first.nextCursor ?? undefined });
    expect(second.items.length).toBeGreaterThan(0);
    const ids = [...first.items, ...second.items].map((a) => a.attemptId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("listReports pages", async () => {
    const client = make("default", 1);
    const first = await client.listReports();
    expect(first.items).toHaveLength(1);
    expect(first.nextCursor).not.toBeNull();
    const second = await client.listReports({ cursor: first.nextCursor ?? undefined });
    expect(second.items).toHaveLength(1);
    expect(second.nextCursor).toBeNull();
    expect(second.items[0].sessionId).not.toBe(first.items[0].sessionId);
  });

  it("getProgress groups answers by day", async () => {
    const points = await make().getProgress({ from: "2000-01-01", to: "2999-12-31" });
    expect(points.length).toBeGreaterThan(0);
    for (const p of points) expect(p.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("Task 12 and 13 methods reject as not implemented", async () => {
    const client = make();
    await expect(client.getMockReport("s")).rejects.toThrow("Not implemented until Task 13");
    await expect(client.retryMockReport("s")).rejects.toThrow("Not implemented until Task 13");
    await expect(client.submitMockTranscript({ sessionId: "s", transcript: { captions: [], utterances: [] } })).rejects.toThrow(
      "Not implemented until Task 12",
    );
  });
});
