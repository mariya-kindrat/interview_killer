import { expect, test } from "vitest";
import { demoSet } from "@/client/mock/demo-set";
import { QuestionSetFileSchema } from "@/domain/schemas";
import {
  parseQuestionSetYaml,
  stringifyQuestionSetFile,
  toQuestionSetFile,
} from "@/domain/question-set-file";

test("toQuestionSetFile of the demo set parses with QuestionSetFileSchema", () => {
  const file = toQuestionSetFile(demoSet);
  expect(QuestionSetFileSchema.safeParse(file).success).toBe(true);
  expect(parseQuestionSetYaml(stringifyQuestionSetFile(file))).toEqual(file);
});

test("parseQuestionSetYaml reports the path of an invalid field", () => {
  const file = toQuestionSetFile(demoSet);
  file.parts[0].topics[1].questions[2].kind = "bogus" as never;
  const text = stringifyQuestionSetFile(file);
  expect(() => parseQuestionSetYaml(text)).toThrow("parts.0.topics.1.questions.2.kind");
});

test("parseQuestionSetYaml reports a YAML syntax error readably", () => {
  expect(() => parseQuestionSetYaml("title: [unclosed")).toThrow(/Invalid YAML/);
});

test("parseQuestionSetYaml rejects a duplicate question key with its path", () => {
  const file = toQuestionSetFile(demoSet);
  const dup = file.parts[0].topics[0].questions[0].key;
  file.parts[1].topics[0].questions[2].key = dup;
  expect(() => parseQuestionSetYaml(stringifyQuestionSetFile(file))).toThrow(
    `Duplicate key "${dup}" at parts.1.topics.0.questions.2`,
  );
});
