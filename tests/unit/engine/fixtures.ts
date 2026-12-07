import { AnswerResultSchema, RepeatResultSchema, ScoredSpeechSchema } from "@/domain/schemas";
import type { AnswerResult, RepeatResult, ScoredSpeech } from "@/domain/types";

export const wav = new Blob(["wav"], { type: "audio/wav" });

export const speech: ScoredSpeech = ScoredSpeechSchema.parse({
  transcript: "hello world",
  score: { mode: "unscripted", accuracy: 90, fluency: 88, completeness: null, prosody: null, words: [] },
  durationSec: 12,
});

export const answerResult: AnswerResult = AnswerResultSchema.parse({
  attemptId: "a1",
  questionId: "q1",
  questionVersion: 1,
  speech,
  feedback: {
    content: { verdict: "strong", covered: [], missing: [], notes: "" },
    grammar: [],
    betterPhrasing: "",
    delivery: { pace: "good", fillerWords: [], tone: "", notes: "" },
    sentenceToRepeat: null,
    spokenSummary: "",
  },
});

export function repeatResult(passed: boolean): RepeatResult {
  return RepeatResultSchema.parse({ attemptId: "a1", speech, passed });
}
