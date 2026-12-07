import { describe, expect, it } from "vitest";
import { QuestionSchema, TopicSchema } from "@/domain/schemas";
import { buildTopicPlan, plannedQuestionCount } from "@/engine/question-plan";

const question = (id: string, position: number, archived = false) =>
  QuestionSchema.parse({
    id, key: id, topicId: "t", prompt: id, referenceAnswer: "", keyPoints: [],
    kind: "technical", position, archived, version: 1,
  });

const topic = TopicSchema.parse({
  id: "t", partId: "p", title: "T", position: 0, archived: false,
  questions: [question("c", 2), question("a", 0), question("x", 1, true), question("b", 1)],
});

describe("buildTopicPlan", () => {
  it("topic plan excludes archived questions", () => {
    const ids = buildTopicPlan(topic, { shuffle: false }).map((q) => q.id);
    expect(ids).toEqual(["a", "b", "c"]);
  });

  it("topic plan with shuffle and seeded random is deterministic", () => {
    const seeded = () => {
      let n = 0;
      return () => [0.1, 0.7, 0.4][n++ % 3];
    };
    const first = buildTopicPlan(topic, { shuffle: true, random: seeded() }).map((q) => q.id);
    const second = buildTopicPlan(topic, { shuffle: true, random: seeded() }).map((q) => q.id);
    expect(first).toEqual(second);
    expect(first).toEqual(["c", "b", "a"]);
    expect(topic.questions).toHaveLength(4);
  });
});

describe("plannedQuestionCount", () => {
  it("plannedQuestionCount is 5 for 20 minutes and 1 for 3 minutes", () => {
    expect(plannedQuestionCount(20)).toBe(5);
    expect(plannedQuestionCount(3)).toBe(1);
  });
});
