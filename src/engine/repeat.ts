import type { PronunciationScore, WordScore } from "@/domain/types";

export const REPEAT_TARGET = 85;

const BLOCKING_ERRORS = new Set<WordScore["error"]>(["mispronunciation", "omission", "insertion"]);

/** The one definition of "passed" for a repeat attempt (client mock and server). */
export function isRepeatPassed(score: PronunciationScore, target = REPEAT_TARGET): boolean {
  return (
    score.accuracy >= target &&
    !score.words.some((word) => BLOCKING_ERRORS.has(word.error))
  );
}
