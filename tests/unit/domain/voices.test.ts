import { describe, expect, it } from "vitest";
import { VOICES } from "@/domain/voices";

describe("VOICES", () => {
  it("offers the spike shortlist, Ava first as the default (decision 0006)", () => {
    expect(VOICES.map((voice) => voice.label)).toEqual(["Ava", "Aria", "Andrew", "Steffan"]);
  });

  it("offers two female and two male voices with unique ids", () => {
    expect(VOICES.filter((voice) => voice.gender === "female")).toHaveLength(2);
    expect(VOICES.filter((voice) => voice.gender === "male")).toHaveLength(2);
    expect(new Set(VOICES.map((voice) => voice.id)).size).toBe(VOICES.length);
  });
});
