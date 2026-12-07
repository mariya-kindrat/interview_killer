import { allQuestions, buildFeedback, buildScore, scoreSpeech } from "@/client/mock/mock-results";
import type { ReportMeta } from "@/client/mock/mock-results";
import type { Feedback, MockReport, ScoredSpeech } from "@/domain/types";

export interface StoredAttempt {
  attemptId: string;
  sessionId: string;
  questionId: string;
  questionVersion: number;
  createdAt: string;
  kind: "answer" | "sentence-repeat";
  speech: ScoredSpeech;
  feedback: Feedback | null;
}

/** In-memory data shared by the mock practice and bank clients. No audio is kept (O2). */
export interface MockStore {
  addAttempt(a: StoredAttempt): void;
  attemptsFor(questionId: string): StoredAttempt[];
  hasAttempts(questionId: string): boolean;
  allAttempts(): StoredAttempt[];
  reports: Map<string, MockReport>;
  /** Start time and length of each report, also known while it is pending. */
  reportMeta: Map<string, ReportMeta>;
}

const DAY_MS = 86_400_000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY_MS).toISOString();

function seedAttempts(): StoredAttempt[] {
  const plan = [
    [0, 3, 8],
    [0, 1, 14],
    [1, 2, 11],
    [1, 0, 20],
    [2, 1, 16],
  ];
  return plan.map(([qi, days, seconds], i) => {
    const question = allQuestions[qi];
    const speech = scoreSpeech({ kind: "unscripted" }, seconds, 1);
    return {
      attemptId: `seed-a${i + 1}`,
      sessionId: "seed-session",
      questionId: question.id,
      questionVersion: question.version,
      createdAt: daysAgo(days),
      kind: "answer",
      speech,
      feedback: buildFeedback(question, speech.score),
    };
  });
}

function seedReady(): [MockReport, ReportMeta] {
  const startedAt = daysAgo(2);
  const report: MockReport = {
    status: "ready",
    sessionId: "seed-report-ready",
    startedAt,
    durationSec: 600,
    overall: "A solid first mock. Clear structure, a few missing details on async code.",
    questions: allQuestions.slice(0, 3).map((q, i) => ({
      questionId: q.id,
      prompt: q.prompt,
      verdict: (["strong", "partial", "missing"] as const)[i],
      notes: "Reference points were covered in part.",
    })),
    language: [
      {
        original: "I am working on it since two years",
        corrected: "I have been working on it for two years",
        explanation: "Use the present perfect continuous with for.",
      },
    ],
    delivery: { pace: "good", fillerWords: ["um", "like"], tone: "Calm and clear", notes: "Steady pace." },
    sentencesToPractice: ["I kept the state close to where it is used.", "The API returns a typed result."],
    score: buildScore("unscripted", "I built a recipe planner", 82),
  };
  return [report, { startedAt, durationSec: 600 }];
}

interface SeedState {
  attempts: StoredAttempt[];
  reports: Map<string, MockReport>;
  reportMeta: Map<string, ReportMeta>;
}

function seedState(): SeedState {
  const [ready, readyMeta] = seedReady();
  return {
    attempts: seedAttempts(),
    reports: new Map<string, MockReport>([
      [ready.sessionId, ready],
      ["seed-report-pending", { status: "pending", sessionId: "seed-report-pending" }],
    ]),
    reportMeta: new Map([
      [ready.sessionId, readyMeta],
      ["seed-report-pending", { startedAt: daysAgo(0), durationSec: 300 }],
    ]),
  };
}

/**
 * Two reports: one ready and one pending; attempts for three demo questions.
 * Seeded on first access, because the provider creates the store during prerender, where the clock is not allowed.
 */
export function createMockStore(): MockStore {
  let state: SeedState | undefined;
  const data = () => (state ??= seedState());
  return {
    addAttempt: (a) => void data().attempts.push(a),
    attemptsFor: (id) => data().attempts.filter((a) => a.questionId === id),
    hasAttempts: (id) => data().attempts.some((a) => a.questionId === id),
    allAttempts: () => [...data().attempts],
    get reports() {
      return data().reports;
    },
    get reportMeta() {
      return data().reportMeta;
    },
  };
}
