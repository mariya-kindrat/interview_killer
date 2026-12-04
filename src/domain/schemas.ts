import { z } from "zod";
import { VOICES } from "./voices";

const score100 = z.number().min(0).max(100);
const nonEmpty = z.string().min(1);
const nonNeg = z.number().min(0);
const nonNegInt = z.int().min(0);

/** Content verdict shared by feedback and mock report questions. */
export const VerdictSchema = z.enum(["strong", "partial", "missing"]);

export const TemperamentSchema = z.enum(["kind", "neutral", "tough"]);
export const QuestionKindSchema = z.enum([
  "technical",
  "behavioral",
  "project-story",
]);

export const QuestionSchema = z.object({
  id: nonEmpty,
  key: nonEmpty,
  topicId: nonEmpty,
  prompt: z.string(),
  referenceAnswer: z.string(),
  keyPoints: z.array(z.string()),
  kind: QuestionKindSchema,
  position: nonNegInt,
  archived: z.boolean(),
  version: z.int().min(1),
});

export const TopicSchema = z.object({
  id: nonEmpty,
  partId: nonEmpty,
  title: z.string(),
  position: nonNegInt,
  archived: z.boolean(),
  questions: z.array(QuestionSchema),
});

export const PartSchema = z.object({
  id: nonEmpty,
  setId: nonEmpty,
  title: z.string(),
  position: nonNegInt,
  archived: z.boolean(),
  topics: z.array(TopicSchema),
});

export const QuestionSetSchema = z.object({
  id: nonEmpty,
  title: z.string(),
  visibility: z.enum(["private", "public"]),
  editable: z.boolean(),
  parts: z.array(PartSchema),
});

export const PersonaSchema = z.object({
  voiceId: nonEmpty,
  temperament: TemperamentSchema,
});

export const LiveTierSchema = z.enum(["standard", "premium"]);

export const WordScoreSchema = z.object({
  word: z.string(),
  accuracy: score100,
  error: z.enum([
    "none",
    "mispronunciation",
    "omission",
    "insertion",
    "unexpected-break",
    "missing-break",
    "monotone",
  ]),
  phonemes: z
    .array(z.object({ phoneme: z.string(), accuracy: score100 }))
    .optional(),
});

export const PronunciationScoreSchema = z.object({
  mode: z.enum(["scripted", "unscripted"]),
  accuracy: score100,
  fluency: score100,
  completeness: score100.nullable(),
  prosody: score100.nullable(),
  words: z.array(WordScoreSchema),
});

export const ScoredSpeechSchema = z.object({
  transcript: z.string(),
  score: PronunciationScoreSchema,
  durationSec: nonNeg,
});

const GrammarSchema = z.array(
  z.object({
    original: z.string(),
    corrected: z.string(),
    explanation: z.string(),
  }),
);

const DeliverySchema = z.object({
  pace: z.enum(["slow", "good", "fast"]),
  fillerWords: z.array(z.string()),
  tone: z.string(),
  notes: z.string(),
});

/** Kept flat and simple: it becomes a Claude structured-output schema in Phase 3. */
export const FeedbackSchema = z.object({
  content: z.object({
    verdict: VerdictSchema,
    covered: z.array(z.string()),
    missing: z.array(z.string()),
    notes: z.string(),
  }),
  grammar: GrammarSchema,
  betterPhrasing: z.string(),
  delivery: DeliverySchema,
  sentenceToRepeat: z.string().nullable(),
  spokenSummary: z.string(),
});

export const AnswerResultSchema = z.object({
  attemptId: nonEmpty,
  questionId: nonEmpty,
  questionVersion: z.int().min(1),
  speech: ScoredSpeechSchema,
  feedback: FeedbackSchema,
});

/** `passed` comes from `isRepeatPassed` (client implementation or server), never from the UI. */
export const RepeatResultSchema = z.object({
  attemptId: nonEmpty,
  speech: ScoredSpeechSchema,
  passed: z.boolean(),
});

/**
 * `no-transcript`: the transcript did not arrive within the grace period after the call
 * ended; a retry cannot help. `generation-failed`: the report job failed and can be retried.
 */
export const MockReportSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("pending"), sessionId: nonEmpty }),
  z.object({
    status: z.literal("failed"),
    sessionId: nonEmpty,
    reason: z.enum(["no-transcript", "generation-failed"]),
    message: z.string(),
  }),
  z.object({
    status: z.literal("ready"),
    sessionId: nonEmpty,
    startedAt: z.iso.datetime(),
    durationSec: nonNeg,
    overall: z.string(),
    questions: z.array(
      z.object({
        questionId: nonEmpty,
        prompt: z.string(),
        verdict: VerdictSchema,
        notes: z.string(),
      }),
    ),
    language: GrammarSchema,
    delivery: DeliverySchema,
    sentencesToPractice: z.array(z.string()),
    score: PronunciationScoreSchema,
  }),
]);

/** Final captions plus the live scores of her utterances, with offsets from call start. */
export const MockTranscriptSchema = z.object({
  captions: z.array(
    z.object({
      itemId: nonEmpty,
      speaker: z.enum(["interviewer", "candidate"]),
      text: z.string(),
      startSec: nonNeg,
    }),
  ),
  utterances: z.array(
    z.object({ startSec: nonNeg, speech: ScoredSpeechSchema }),
  ),
});

export const BlockReasonSchema = z.enum([
  "daily-quota",
  "spend-cap",
  "demo-budget",
]);

/** `scoringLeftToday` counts Azure scoring tokens; `null` means no daily limit. */
export const DrillLimitsSchema = z.object({
  scoringLeftToday: nonNegInt.nullable(),
  blocked: BlockReasonSchema.nullable(),
  resetsAt: z.iso.datetime().nullable(),
});

/** `minutes: []` means no call is available now. */
export const MockLimitsSchema = z.object({
  minutes: z.array(nonNegInt),
  tiers: z.array(LiveTierSchema),
  blocked: BlockReasonSchema.nullable(),
  resetsAt: z.iso.datetime().nullable(),
});

/** `spendWarning` is true for the owner at 75% of budget. */
export const LimitsSchema = z.object({
  role: z.enum(["owner", "visitor"]),
  drill: DrillLimitsSchema,
  mock: MockLimitsSchema,
  spendWarning: z.boolean(),
});

export const UserSettingsSchema = z.object({
  persona: PersonaSchema,
  liveTier: LiveTierSchema,
  hideQuestionText: z.boolean(),
  answerLimitSec: z.literal([60, 90, 120, 180]),
  privacyAcceptedAt: z.iso.datetime().nullable(),
});

export const DEFAULT_SETTINGS: z.infer<typeof UserSettingsSchema> = {
  persona: { voiceId: VOICES[0].id, temperament: "neutral" },
  liveTier: "standard",
  hideQuestionText: false,
  answerLimitSec: 120,
  privacyAcceptedAt: null,
};

/** Speech is requested by typed reference, never free text (decision 0006). */
export const SpeakRequestSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("question"), questionId: nonEmpty }),
  z.object({ kind: z.literal("feedback"), attemptId: nonEmpty }),
  z.object({ kind: z.literal("repeat-target"), attemptId: nonEmpty }),
  z.object({
    kind: z.literal("report-sentence"),
    sessionId: nonEmpty,
    index: nonNegInt,
  }),
  z.object({ kind: z.literal("sample"), voiceId: nonEmpty }),
]);

/** YAML file format. Order in the file is the position; import matches questions by `key`. */
export const QuestionSetFileSchema = z.object({
  title: z.string(),
  parts: z.array(
    z.object({
      title: z.string(),
      topics: z.array(
        z.object({
          title: z.string(),
          questions: z.array(
            z.object({
              key: nonEmpty,
              prompt: z.string(),
              referenceAnswer: z.string(),
              keyPoints: z.array(z.string()),
              kind: QuestionKindSchema,
            }),
          ),
        }),
      ),
    }),
  ),
});
