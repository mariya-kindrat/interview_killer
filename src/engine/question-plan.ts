import type { Question, Topic } from "@/domain/types";

export const MINUTES_PER_MOCK_QUESTION = 4;

/**
 * Non-archived questions of a topic, by position or shuffled (Fisher-Yates).
 * Never mutates the topic.
 */
export function buildTopicPlan(
  topic: Topic,
  opts: { shuffle: boolean; random?: () => number },
): Question[] {
  const plan = topic.questions
    .filter((question) => !question.archived)
    .sort((a, b) => a.position - b.position);
  if (!opts.shuffle) return plan;
  const random = opts.random ?? Math.random;
  for (let i = plan.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [plan[i], plan[j]] = [plan[j], plan[i]];
  }
  return plan;
}

/** How many questions fit in a mock interview of the given length. */
export function plannedQuestionCount(minutes: number): number {
  return Math.max(1, Math.floor(minutes / MINUTES_PER_MOCK_QUESTION));
}
