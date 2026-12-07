import { describe, expect, it } from "vitest";
import { createMockStore } from "@/client/mock/mock-store";
import { FeedbackSchema, MockReportSchema, ScoredSpeechSchema } from "@/domain/schemas";

describe("mock store", () => {
  it("the seeded store has one pending report", () => {
    const store = createMockStore();
    const reports = [...store.reports.values()];
    expect(reports).toHaveLength(2);
    expect(reports.filter((r) => r.status === "pending")).toHaveLength(1);
    for (const report of reports) expect(MockReportSchema.safeParse(report).success).toBe(true);
  });

  it("is seeded with attempts for three demo questions", () => {
    const store = createMockStore();
    const seeded = new Set(store.allAttempts().map((a) => a.questionId));
    expect(seeded.size).toBe(3);
    for (const id of seeded) expect(store.hasAttempts(id)).toBe(true);
    expect(store.hasAttempts("nope")).toBe(false);
  });

  it("addAttempt makes the attempt visible through attemptsFor", () => {
    const store = createMockStore();
    const [first] = store.allAttempts();
    store.addAttempt({ ...first, attemptId: "new-1", questionId: "q-new" });
    expect(store.attemptsFor("q-new").map((a) => a.attemptId)).toEqual(["new-1"]);
  });

  it("every seeded attempt parses with its schemas", () => {
    for (const a of createMockStore().allAttempts()) {
      expect(ScoredSpeechSchema.safeParse(a.speech).success).toBe(true);
      if (a.feedback) expect(FeedbackSchema.safeParse(a.feedback).success).toBe(true);
    }
  });
});
