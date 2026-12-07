import { parse, stringify } from "yaml";
import { QuestionSetFileSchema } from "./schemas";
import type { QuestionSet, QuestionSetFile } from "./types";

/** Converts a set to the file format: archived items, ids and versions are dropped, order is kept. */
export function toQuestionSetFile(set: QuestionSet): QuestionSetFile {
  return {
    title: set.title,
    parts: set.parts
      .filter((p) => !p.archived)
      .map((p) => ({
        title: p.title,
        topics: p.topics
          .filter((t) => !t.archived)
          .map((t) => ({
            title: t.title,
            questions: t.questions
              .filter((q) => !q.archived)
              .map(({ key, prompt, referenceAnswer, keyPoints, kind }) => ({
                key,
                prompt,
                referenceAnswer,
                keyPoints,
                kind,
              })),
          })),
      })),
  };
}

/** Serializes a file to YAML text. */
export function stringifyQuestionSetFile(file: QuestionSetFile): string {
  return stringify(file);
}

/** Parses YAML text and validates it. Errors name the dotted path of the first invalid field. */
export function parseQuestionSetYaml(text: string): QuestionSetFile {
  let data: unknown;
  try {
    data = parse(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Invalid YAML: ${reason}`);
  }
  const result = QuestionSetFileSchema.safeParse(data);
  if (result.success) {
    assertUniqueKeys(result.data);
    return result.data;
  }
  const issue = result.error.issues[0];
  const path = issue.path.join(".") || "(root)";
  throw new Error(`Invalid question file at ${path}: ${issue.message}`);
}

function assertUniqueKeys(file: QuestionSetFile) {
  const seen = new Set<string>();
  file.parts.forEach((p, pi) =>
    p.topics.forEach((t, ti) =>
      t.questions.forEach((q, qi) => {
        if (seen.has(q.key)) {
          throw new Error(`Duplicate key "${q.key}" at parts.${pi}.topics.${ti}.questions.${qi}`);
        }
        seen.add(q.key);
      }),
    ),
  );
}
