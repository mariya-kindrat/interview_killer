import { demoSet } from "@/client/mock/demo-set";
import type { AttemptSummary, MockReportSummary, Page, ProgressPoint, QuestionStat, ScoringMode } from "@/client/practice-client";
import type {
  Feedback,
  PronunciationScore,
  Question,
  ScoredSpeech,
  WordScore,
} from "@/domain/types";

const SAMPLE_RATE = 16000;
const SCRIPTED_ACCURACY = [70, 80, 88];
const UNSCRIPTED_TRANSCRIPT =
  "I built a recipe planner with React and a small API and I kept the state close to where it was used";

export const allQuestions: Question[] = demoSet.parts.flatMap((p) => p.topics.flatMap((t) => t.questions));

export function findQuestion(id: string): Question | undefined {
  return allQuestions.find((q) => q.id === id);
}

export function secondsFromSamples(samples: number): number {
  return samples / SAMPLE_RATE;
}

/** 16 kHz mono 16-bit WAV: 32000 bytes per second after a 44 byte header. */
export function secondsFromWav(bytes: number): number {
  return Math.max(0, bytes - 44) / (SAMPLE_RATE * 2);
}

function words(text: string, accuracy: number, flawed: boolean): WordScore[] {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((word, i) => {
      const bad = flawed && i === 0;
      return { word, accuracy: bad ? 55 : accuracy, error: bad ? "mispronunciation" : "none" };
    });
}

export function buildScore(mode: ScoringMode["kind"], text: string, accuracy: number): PronunciationScore {
  const scripted = mode === "scripted";
  return {
    mode,
    accuracy,
    fluency: Math.max(0, accuracy - 3),
    completeness: scripted ? 100 : null,
    prosody: Math.max(0, accuracy - 5),
    words: words(text, accuracy, scripted && accuracy < 85),
  };
}

/**
 * Deterministic scoring. Unscripted accuracy grows with duration; scripted accuracy climbs
 * 70, 80, 88 with the attempt number for the same target text.
 */
export function scoreSpeech(mode: ScoringMode, durationSec: number, attemptNo: number): ScoredSpeech {
  if (mode.kind === "scripted") {
    const accuracy = SCRIPTED_ACCURACY[Math.min(attemptNo, SCRIPTED_ACCURACY.length) - 1];
    return { transcript: mode.referenceText, score: buildScore("scripted", mode.referenceText, accuracy), durationSec };
  }
  const accuracy = Math.min(95, Math.round(60 + durationSec * 2));
  return { transcript: UNSCRIPTED_TRANSCRIPT, score: buildScore("unscripted", UNSCRIPTED_TRANSCRIPT, accuracy), durationSec };
}

/** Speech for a submitted score; the duration is estimated from the transcript. */
export function speechFor(transcript: string, score: PronunciationScore): ScoredSpeech {
  return { transcript, score, durationSec: Math.round(transcript.split(/\s+/).filter(Boolean).length / 2.5) };
}

function firstSentence(text: string): string | null {
  return text.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? (text || null);
}

/** Deterministic feedback: the verdict follows the accuracy, key points split by the verdict. */
export function buildFeedback(question: Question | undefined, score: PronunciationScore): Feedback {
  const verdict = score.accuracy >= 85 ? "strong" : score.accuracy >= 70 ? "partial" : "missing";
  const points = question?.keyPoints ?? [];
  const covered = verdict === "strong" ? points : verdict === "partial" ? points.slice(0, Math.ceil(points.length / 2)) : [];
  return {
    content: {
      verdict,
      covered,
      missing: points.filter((p) => !covered.includes(p)),
      notes: verdict === "strong" ? "You covered the main ideas." : "Add the missing points next time.",
    },
    grammar:
      verdict === "strong"
        ? []
        : [
            {
              original: "I am working on it since two years",
              corrected: "I have been working on it for two years",
              explanation: "Use the present perfect continuous with for.",
            },
          ],
    betterPhrasing: "I built it with React and kept the state close to where it is used.",
    delivery: { pace: "good", fillerWords: ["um"], tone: "Calm and clear", notes: "Steady pace. Pause instead of using fillers." },
    sentenceToRepeat: question ? firstSentence(question.referenceAnswer) : null,
    spokenSummary: `Your answer was ${verdict}. ${verdict === "strong" ? "Nice work." : "Try once more."}`,
  };
}

/** Pages with an opaque cursor (the offset, base64). */
export function paginate<T>(items: T[], pageSize: number, cursor?: string): Page<T> {
  const start = cursor ? Number(atob(cursor)) : 0;
  const end = start + pageSize;
  return { items: items.slice(start, end), nextCursor: end < items.length ? btoa(String(end)) : null };
}

export function attemptSummary(a: {
  attemptId: string;
  questionVersion: number;
  createdAt: string;
  speech: ScoredSpeech;
  feedback: Feedback | null;
}): AttemptSummary {
  return {
    attemptId: a.attemptId,
    questionVersion: a.questionVersion,
    createdAt: a.createdAt,
    accuracy: a.speech.score.accuracy,
    verdict: a.feedback?.content.verdict ?? null,
  };
}

export type ReportMeta = Pick<MockReportSummary, "startedAt" | "durationSec">;

const average = (values: number[]) => Math.round(values.reduce((a, b) => a + b, 0) / values.length);

type Scored = { createdAt: string; kind: string; speech: ScoredSpeech; feedback: Feedback | null };

/** One point per UTC day (inclusive range) from answer attempts. */
export function progressFrom(attempts: Scored[], from: string, to: string): ProgressPoint[] {
  const byDay = Map.groupBy(
    attempts.filter((a) => a.kind === "answer"),
    (a) => a.createdAt.slice(0, 10),
  );
  return [...byDay]
    .filter(([date]) => date >= from && date <= to)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, day]) => {
      const prosody = day.flatMap((a) => (a.speech.score.prosody === null ? [] : [a.speech.score.prosody]));
      return {
        date,
        accuracy: average(day.map((a) => a.speech.score.accuracy)),
        fluency: average(day.map((a) => a.speech.score.fluency)),
        prosody: prosody.length ? average(prosody) : null,
        contentStrongShare: day.filter((a) => a.feedback?.content.verdict === "strong").length / day.length,
      };
    });
}

/** Answer attempts only; sentence repeats do not count. */
export function statsFrom(
  attempts: { questionId: string; kind: string; speech: ScoredSpeech }[],
): Record<string, QuestionStat> {
  const stats: Record<string, QuestionStat> = {};
  for (const { questionId, speech } of attempts.filter((a) => a.kind === "answer")) {
    const stat = (stats[questionId] ??= { bestAccuracy: null, attempts: 0 });
    stat.attempts += 1;
    stat.bestAccuracy = Math.max(stat.bestAccuracy ?? 0, speech.score.accuracy);
  }
  return stats;
}
