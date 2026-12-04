import { describe, expect, it } from "vitest";
import { demoSet } from "@/client/mock/demo-set";
import {
  DEFAULT_SETTINGS,
  FeedbackSchema,
  LimitsSchema,
  MockReportSchema,
  MockTranscriptSchema,
  PronunciationScoreSchema,
  QuestionSetFileSchema,
  QuestionSchema,
  QuestionSetSchema,
  ScoredSpeechSchema,
  SpeakRequestSchema,
  UserSettingsSchema,
  VerdictSchema,
  WordScoreSchema,
} from "@/domain/schemas";
import { VOICES } from "@/domain/voices";

const score = {
  mode: "unscripted",
  accuracy: 90,
  fluency: 80,
  completeness: null,
  prosody: null,
  words: [],
};

const feedback = {
  content: { verdict: "strong", covered: ["a"], missing: [], notes: "Good." },
  grammar: [],
  betterPhrasing: "Better.",
  delivery: { pace: "good", fillerWords: [], tone: "calm", notes: "Fine." },
  sentenceToRepeat: null,
  spokenSummary: "Nice job.",
};

const speech = { transcript: "hello", score, durationSec: 3 };

const allQuestions = demoSet.parts.flatMap((p) =>
  p.topics.flatMap((t) => t.questions),
);

describe("domain schemas", () => {
  it("demoSet parses with QuestionSetSchema", () => {
    expect(QuestionSetSchema.safeParse(demoSet).success).toBe(true);
  });

  it("every demo question key is unique", () => {
    const keys = allQuestions.map((q) => q.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("demo set reshaped to the file shape parses with QuestionSetFileSchema", () => {
    const file = {
      title: demoSet.title,
      parts: demoSet.parts.map((p) => ({
        title: p.title,
        topics: p.topics.map((t) => ({
          title: t.title,
          questions: t.questions.map((q) => ({
            key: q.key,
            prompt: q.prompt,
            referenceAnswer: q.referenceAnswer,
            keyPoints: q.keyPoints,
            kind: q.kind,
          })),
        })),
      })),
    };
    expect(QuestionSetFileSchema.safeParse(file).success).toBe(true);
  });

  it("demo set parent ids match the tree", () => {
    for (const part of demoSet.parts) {
      for (const topic of part.topics) {
        expect(topic.partId).toBe(part.id);
        for (const q of topic.questions) expect(q.topicId).toBe(topic.id);
      }
    }
  });

  it("ScoredSpeechSchema rejects a negative durationSec", () => {
    expect(
      ScoredSpeechSchema.safeParse({ ...speech, durationSec: -1 }).success,
    ).toBe(false);
  });

  it("QuestionSetFileSchema rejects an empty question key", () => {
    const file = {
      title: "t",
      parts: [
        {
          title: "p",
          topics: [
            {
              title: "t",
              questions: [
                {
                  key: "",
                  prompt: "p",
                  referenceAnswer: "a",
                  keyPoints: [],
                  kind: "technical",
                },
              ],
            },
          ],
        },
      ],
    };
    expect(QuestionSetFileSchema.safeParse(file).success).toBe(false);
  });

  it("QuestionSchema rejects version 0", () => {
    const q = demoSet.parts[0].topics[0].questions[0];
    expect(QuestionSchema.safeParse({ ...q, version: 0 }).success).toBe(false);
  });

  it("VerdictSchema accepts only the three verdicts", () => {
    expect(VerdictSchema.safeParse("partial").success).toBe(true);
    expect(VerdictSchema.safeParse("great").success).toBe(false);
  });

  it("PronunciationScoreSchema rejects accuracy 101", () => {
    expect(
      PronunciationScoreSchema.safeParse({ ...score, accuracy: 101 }).success,
    ).toBe(false);
  });

  it("PronunciationScoreSchema accepts completeness and prosody null", () => {
    expect(PronunciationScoreSchema.safeParse(score).success).toBe(true);
  });

  it("WordScoreSchema accepts every Azure error type", () => {
    const errors = [
      "none",
      "mispronunciation",
      "omission",
      "insertion",
      "unexpected-break",
      "missing-break",
      "monotone",
    ];
    for (const error of errors) {
      expect(
        WordScoreSchema.safeParse({ word: "hi", accuracy: 50, error }).success,
      ).toBe(true);
    }
  });

  it("FeedbackSchema accepts sentenceToRepeat null", () => {
    expect(FeedbackSchema.safeParse(feedback).success).toBe(true);
  });

  it("MockReportSchema accepts a pending report without a body", () => {
    expect(
      MockReportSchema.safeParse({ status: "pending", sessionId: "s1" })
        .success,
    ).toBe(true);
  });

  it("MockReportSchema rejects a failed report without a reason", () => {
    expect(
      MockReportSchema.safeParse({
        status: "failed",
        sessionId: "s1",
        message: "boom",
      }).success,
    ).toBe(false);
  });

  it("MockTranscriptSchema accepts captions and scored utterances", () => {
    const transcript = {
      captions: [
        { itemId: "i1", speaker: "interviewer", text: "Hi", startSec: 0 },
        { itemId: "i2", speaker: "candidate", text: "Hello", startSec: 2.5 },
      ],
      utterances: [{ startSec: 2.5, speech }],
    };
    expect(MockTranscriptSchema.safeParse(transcript).success).toBe(true);
  });

  it("LimitsSchema accepts a visitor blocked for mock but not for drill", () => {
    const limits = {
      role: "visitor",
      drill: { scoringLeftToday: 5, blocked: null, resetsAt: null },
      mock: {
        minutes: [],
        tiers: [],
        blocked: "demo-budget",
        resetsAt: "2026-12-05T00:00:00.000Z",
      },
      spendWarning: false,
    };
    expect(LimitsSchema.safeParse(limits).success).toBe(true);
  });

  it("DEFAULT_SETTINGS parses with UserSettingsSchema and uses the first voice", () => {
    expect(UserSettingsSchema.safeParse(DEFAULT_SETTINGS).success).toBe(true);
    expect(DEFAULT_SETTINGS.persona.voiceId).toBe(VOICES[0].id);
  });

  it("SpeakRequestSchema rejects free text", () => {
    expect(
      SpeakRequestSchema.safeParse({ kind: "text", text: "say this" }).success,
    ).toBe(false);
    expect(
      SpeakRequestSchema.safeParse({ kind: "question", questionId: "q1" })
        .success,
    ).toBe(true);
  });
});
