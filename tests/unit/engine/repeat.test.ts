import { describe, expect, it } from "vitest";
import { PronunciationScoreSchema } from "@/domain/schemas";
import type { WordScore } from "@/domain/types";
import { isRepeatPassed } from "@/engine/repeat";

const score = (accuracy: number, errors: WordScore["error"][] = []) =>
  PronunciationScoreSchema.parse({
    mode: "scripted", accuracy, fluency: 80, completeness: 100, prosody: 80,
    words: errors.map((error) => ({ word: "w", accuracy: 70, error })),
  });

describe("isRepeatPassed", () => {
  it("false at 84, true at 85 with no word errors, false at 90 with one mispronunciation, true at 85 with only a monotone word", () => {
    expect(isRepeatPassed(score(84))).toBe(false);
    expect(isRepeatPassed(score(85))).toBe(true);
    expect(isRepeatPassed(score(90, ["mispronunciation"]))).toBe(false);
    expect(isRepeatPassed(score(85, ["monotone"]))).toBe(true);
  });

  it("blocks omission and insertion but not break errors, and honors a custom target", () => {
    expect(isRepeatPassed(score(95, ["omission"]))).toBe(false);
    expect(isRepeatPassed(score(95, ["insertion"]))).toBe(false);
    expect(isRepeatPassed(score(95, ["unexpected-break", "missing-break"]))).toBe(true);
    expect(isRepeatPassed(score(70), 70)).toBe(true);
  });
});
