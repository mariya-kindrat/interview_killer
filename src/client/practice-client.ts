import type { PcmSink } from "@/audio/pcm";
import type {
  BlockReason,
  Feedback,
  LiveTier,
  Limits,
  MockReport,
  MockTranscript,
  Persona,
  PronunciationScore,
  RepeatResult,
  ScoredSpeech,
  SpeakRequest,
} from "@/domain/types";

/** A paid call refused for a limit at request time. The UI shows a blocked state, never Retry. */
export class LimitReachedError extends Error {
  constructor(
    readonly reason: BlockReason,
    readonly resetsAt: string | null,
  ) {
    super(`Limit reached: ${reason}`);
    this.name = "LimitReachedError";
  }
}

export interface PlayableAudio {
  play(): Promise<void>;
  stop(): void;
}

export type ScoringMode = { kind: "unscripted" } | { kind: "scripted"; referenceText: string };

/**
 * `stop()` rejects with a plain `Error` after a timeout (config) instead of hanging, so the UI
 * offers Retry through `scoreRecording` (spike item 1).
 */
export interface ScoringSession extends PcmSink {
  stop(): Promise<ScoredSpeech>;
  cancel(): void;
}

export type RepeatTarget = {
  text: string;
  source: { kind: "attempt"; attemptId: string } | { kind: "report"; sessionId: string; index: number };
};

export type Page<T> = { items: T[]; nextCursor: string | null };

export interface QuestionStat {
  bestAccuracy: number | null;
  attempts: number;
}

export interface AttemptSummary {
  attemptId: string;
  questionVersion: number;
  createdAt: string;
  accuracy: number;
  verdict: Feedback["content"]["verdict"] | null;
}

export interface MockReportSummary {
  sessionId: string;
  startedAt: string;
  durationSec: number;
  status: MockReport["status"];
}

export interface ProgressPoint {
  /** YYYY-MM-DD, UTC. */
  date: string;
  accuracy: number;
  fluency: number;
  prosody: number | null;
  /** 0-1: share of that day's answers with verdict "strong". */
  contentStrongShare: number;
}

export interface MockCallConfig {
  setId: string;
  partIds: string[];
  minutes: number;
  persona: Persona;
  tier: LiveTier;
}

export type MockCallStatus = "connecting" | "interviewer-speaking" | "listening";
export type MockEndReason = "time-up" | "server-ended" | "user-ended" | "error";
export type MockCaption = {
  itemId: string;
  speaker: "interviewer" | "candidate";
  text: string;
  final: boolean;
};

export interface MockCallHandlers {
  onStatus(s: MockCallStatus): void;
  /** Called exactly once. */
  onEnded(e: { reason: MockEndReason }): void;
  onCaption(c: MockCaption): void;
  onUserSpeaking(speaking: boolean): void;
  onError(e: { kind: "microphone-denied" | "connection-failed" | "provider-error"; message: string }): void;
}

/** The server ends every call (decision 0009); `end()` resolves once it confirms the hangup. */
export interface MockCall {
  sessionId: string;
  /** ISO time from the server. */
  endsAt: string;
  mute(m: boolean): void;
  end(): Promise<void>;
  transcript(): MockTranscript;
}

/**
 * The only door from the UI to providers. Paid calls (`speak`, `beginScoring`, `scoreRecording`,
 * `submitTurn`, `startMockCall`) throw `LimitReachedError` when refused for a limit; every other
 * failure is a plain `Error` (shown with Retry).
 */
export interface PracticeClient {
  getLimits(): Promise<Limits>;
  startSession(i: { mode: "drill" | "topic"; persona: Persona; topicId?: string }): Promise<{ sessionId: string }>;
  speak(req: SpeakRequest, persona: Persona): Promise<PlayableAudio>;
  /** Uses one scoring token. */
  beginScoring(i: { mode: ScoringMode }): Promise<ScoringSession>;
  /** Scoring Retry path; uses one scoring token. The WAV is scored and discarded. */
  scoreRecording(i: { wav: Blob; mode: ScoringMode }): Promise<ScoredSpeech>;
  /** Idempotent by `attemptId`. */
  submitTurn(i: {
    sessionId: string;
    attemptId: string;
    questionId: string;
    questionVersion: number;
    transcript: string;
    score: PronunciationScore;
  }): Promise<Feedback>;
  submitRepeat(i: {
    sessionId: string;
    attemptId: string;
    target: RepeatTarget;
    transcript: string;
    score: PronunciationScore;
  }): Promise<RepeatResult>;
  startMockCall(c: MockCallConfig, h: MockCallHandlers): Promise<MockCall>;
  /** Idempotent by `sessionId`; starts the report. */
  submitMockTranscript(i: { sessionId: string; transcript: MockTranscript }): Promise<void>;
  /** `null` means no such report for this user. */
  getMockReport(sessionId: string): Promise<MockReport | null>;
  retryMockReport(sessionId: string): Promise<void>;
  listReports(i?: { cursor?: string }): Promise<Page<MockReportSummary>>;
  getProgress(i: { from: string; to: string }): Promise<ProgressPoint[]>;
  /** Answers only (repeats do not count); only questions with at least one answer are present. */
  getQuestionStats(setId: string): Promise<Record<string, QuestionStat>>;
  /** Newest first; includes sentence repeats (verdict null). */
  listAttempts(questionId: string, i?: { cursor?: string }): Promise<Page<AttemptSummary>>;
}
