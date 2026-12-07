import { demoSet } from "@/client/mock/demo-set";
import {
  attemptSummary,
  buildFeedback,
  findQuestion,
  paginate,
  progressFrom,
  scoreSpeech,
  secondsFromSamples,
  secondsFromWav,
  speechFor,
  statsFrom,
} from "@/client/mock/mock-results";
import { limitsFor, nextUtcMidnight, readMockScenario } from "@/client/mock/mock-scenario";
import type { MockScenario } from "@/client/mock/mock-scenario";
import { createMockStore } from "@/client/mock/mock-store";
import type { MockStore } from "@/client/mock/mock-store";
import { LimitReachedError } from "@/client/practice-client";
import type { PlayableAudio, PracticeClient, ScoringMode } from "@/client/practice-client";
import type { Feedback, SpeakRequest } from "@/domain/types";
import { isRepeatPassed } from "@/engine/repeat";

export type MockPracticeOptions = {
  delayMs?: number;
  scenario?: MockScenario;
  store?: MockStore;
  pageSize?: number;
  /** Used from Task 13 (report polling). */
  reportPendingPolls?: number;
  /** Used from Task 12 (transcript grace period). */
  transcriptGraceMs?: number;
};

const VOICE_KEY = "ik:mock-voice";
const notImplemented = (task: number) => () => Promise.reject(new Error(`Not implemented until Task ${task}`));

function textFor(req: SpeakRequest, store: MockStore): string {
  const attempt = (id: string) => store.allAttempts().find((a) => a.attemptId === id);
  switch (req.kind) {
    case "question":
      return findQuestion(req.questionId)?.prompt ?? "";
    case "feedback":
      return attempt(req.attemptId)?.feedback?.spokenSummary ?? "Nice work.";
    case "repeat-target":
      return attempt(req.attemptId)?.feedback?.sentenceToRepeat ?? "Let us try that sentence again.";
    case "report-sentence": {
      const report = store.reports.get(req.sessionId);
      return (report?.status === "ready" && report.sentencesToPractice[req.index]) || "Practice this sentence.";
    }
    case "sample":
      return "Hi, I will be your interviewer today.";
  }
}

function playable(text: string, delayMs: number): PlayableAudio {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let finish: (() => void) | undefined;
  const speaking = typeof speechSynthesis !== "undefined" && localStorage.getItem(VOICE_KEY) !== null;
  return {
    play: () =>
      new Promise<void>((resolve) => {
        finish = resolve;
        if (speaking) speechSynthesis.speak(new SpeechSynthesisUtterance(text));
        timer = setTimeout(resolve, delayMs);
      }),
    stop() {
      clearTimeout(timer);
      if (speaking) speechSynthesis.cancel();
      finish?.();
    },
  };
}

/** Mock `PracticeClient` for Phase 1: deterministic, no network, scenarios for UI states. */
export function createMockPracticeClient(opts: MockPracticeOptions = {}): PracticeClient {
  const { delayMs = 300, pageSize = 10 } = opts;
  const scenario = opts.scenario ?? readMockScenario();
  const store = opts.store ?? createMockStore();
  const feedbackByAttempt = new Map<string, Feedback>();
  const scriptedAttempts = new Map<string, number>();
  let scoringLeft: number | null = null;
  let scoringLoaded = false;
  /** Read on first use: the provider creates this client during prerender, where the clock is not allowed. */
  const left = () => {
    if (!scoringLoaded) {
      scoringLeft = limitsFor(scenario, new Date()).drill.scoringLeftToday;
      scoringLoaded = true;
    }
    return scoringLeft;
  };
  let failFeedbackPending = scenario === "fail-feedback";

  const quotaError = () => new LimitReachedError("daily-quota", nextUtcMidnight(new Date()));

  function assertDrillOpen() {
    const { blocked, resetsAt } = limitsFor(scenario, new Date()).drill;
    if (blocked) throw new LimitReachedError(blocked, resetsAt);
  }

  function takeScoringToken() {
    assertDrillOpen();
    const remaining = left();
    if (remaining === null) return;
    if (remaining === 0) throw quotaError();
    scoringLeft = remaining - 1;
  }

  function score(mode: ScoringMode, durationSec: number) {
    const key = mode.kind === "scripted" ? mode.referenceText : "";
    const attemptNo = (scriptedAttempts.get(key) ?? 0) + 1;
    if (mode.kind === "scripted") scriptedAttempts.set(key, attemptNo);
    return scoreSpeech(mode, durationSec, attemptNo);
  }

  return {
    async getLimits() {
      const limits = limitsFor(scenario, new Date());
      if (limits.drill.scoringLeftToday === null) return limits;
      const remaining = left();
      const exhausted = remaining === 0 && !limits.drill.blocked;
      const blocked = exhausted ? { blocked: "daily-quota" as const, resetsAt: nextUtcMidnight(new Date()) } : {};
      return { ...limits, drill: { ...limits.drill, scoringLeftToday: remaining, ...blocked } };
    },
    startSession: async () => ({ sessionId: crypto.randomUUID() }),
    async speak(req) {
      assertDrillOpen();
      if (scenario === "fail-speak") throw new Error("Speech failed");
      return playable(textFor(req, store), delayMs);
    },
    async beginScoring({ mode }) {
      takeScoringToken();
      let samples = 0;
      return {
        write: (frame) => void (samples += frame.length),
        stop: async () => {
          if (scenario === "fail-scoring") throw new Error("Scoring failed");
          return score(mode, secondsFromSamples(samples));
        },
        cancel: () => undefined,
      };
    },
    async scoreRecording({ wav, mode }) {
      takeScoringToken();
      return score(mode, secondsFromWav(wav.size));
    },
    async submitTurn(i) {
      assertDrillOpen();
      if (scenario === "blocked-mid-turn") throw quotaError();
      const known = feedbackByAttempt.get(i.attemptId);
      if (known) return known;
      if (failFeedbackPending) {
        failFeedbackPending = false;
        throw new Error("Feedback failed");
      }
      const feedback = buildFeedback(findQuestion(i.questionId), i.score);
      feedbackByAttempt.set(i.attemptId, feedback);
      store.addAttempt({
        attemptId: i.attemptId,
        sessionId: i.sessionId,
        questionId: i.questionId,
        questionVersion: i.questionVersion,
        createdAt: new Date().toISOString(),
        kind: "answer",
        speech: speechFor(i.transcript, i.score),
        feedback,
      });
      return feedback;
    },
    async submitRepeat(i) {
      const { source } = i.target;
      const origin = source.kind === "attempt" ? store.allAttempts().find((a) => a.attemptId === source.attemptId) : undefined;
      const speech = speechFor(i.transcript, i.score);
      store.addAttempt({
        attemptId: i.attemptId,
        sessionId: i.sessionId,
        questionId: origin?.questionId ?? `report-${i.sessionId}`,
        questionVersion: origin?.questionVersion ?? 1,
        createdAt: new Date().toISOString(),
        kind: "sentence-repeat",
        speech,
        feedback: null,
      });
      return { attemptId: i.attemptId, speech, passed: isRepeatPassed(i.score) };
    },
    startMockCall: notImplemented(12),
    submitMockTranscript: notImplemented(12),
    getMockReport: notImplemented(13),
    retryMockReport: notImplemented(13),
    async listReports(i) {
      const summaries = [...store.reports.values()].flatMap((r) => {
        const meta = store.reportMeta.get(r.sessionId);
        return meta ? [{ sessionId: r.sessionId, status: r.status, ...meta }] : [];
      });
      summaries.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
      return paginate(summaries, pageSize, i?.cursor);
    },
    getProgress: async ({ from, to }) => progressFrom(store.allAttempts(), from, to),
    getQuestionStats: async (setId) => (setId === demoSet.id ? statsFrom(store.allAttempts()) : {}),
    async listAttempts(questionId, i) {
      const attempts = store.attemptsFor(questionId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const page = paginate(attempts, pageSize, i?.cursor);
      return { ...page, items: page.items.map(attemptSummary) };
    },
  };
}
