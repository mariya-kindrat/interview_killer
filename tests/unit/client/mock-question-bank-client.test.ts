import { beforeEach, expect, test } from "vitest";
import { demoSet } from "@/client/mock/demo-set";
import { createMockQuestionBankClient } from "@/client/mock/mock-question-bank-client";
import { createMockStore } from "@/client/mock/mock-store";
import { HasHistoryError } from "@/client/question-bank-client";
import type { QuestionBankClient } from "@/client/question-bank-client";
import { parseQuestionSetYaml, stringifyQuestionSetFile, toQuestionSetFile } from "@/domain/question-set-file";
import type { QuestionSet } from "@/domain/types";

let bank: QuestionBankClient;
let store: ReturnType<typeof createMockStore>;
const firstQuestion = demoSet.parts[0].topics[0].questions[0];

beforeEach(() => {
  store = createMockStore();
  bank = createMockQuestionBankClient({ seed: [structuredClone(demoSet)], store });
});

const live = (s: QuestionSet) =>
  s.parts.flatMap((p) => p.topics.flatMap((t) => t.questions));

test("saveQuestion on an existing question bumps version", async () => {
  const saved = await bank.saveQuestion(firstQuestion.topicId, {
    id: firstQuestion.id,
    prompt: "New prompt",
    referenceAnswer: firstQuestion.referenceAnswer,
    keyPoints: firstQuestion.keyPoints,
    kind: firstQuestion.kind,
  });
  expect(saved.version).toBe(firstQuestion.version + 1);
  expect(saved.key).toBe(firstQuestion.key);
});

test("saveQuestion without a key generates one", async () => {
  const saved = await bank.saveQuestion(firstQuestion.topicId, {
    prompt: "Fresh",
    referenceAnswer: "a",
    keyPoints: [],
    kind: "technical",
  });
  expect(saved.key).toMatch(/^q-[0-9a-f]{8}$/);
  expect(saved.version).toBe(1);
});

test("deleteItem question with history throws HasHistoryError", async () => {
  const withHistory = live(demoSet).find((q) => store.hasAttempts(q.id));
  if (!withHistory) throw new Error("seed has no attempts");
  await expect(bank.deleteItem("question", withHistory.id)).rejects.toBeInstanceOf(HasHistoryError);
});

test("deleteItem topic containing a question with history throws HasHistoryError", async () => {
  const withHistory = live(demoSet).find((q) => store.hasAttempts(q.id));
  if (!withHistory) throw new Error("seed has no attempts");
  await expect(bank.deleteItem("topic", withHistory.topicId)).rejects.toBeInstanceOf(HasHistoryError);
});

test("deleteItem removes a question without history", async () => {
  const clean = live(demoSet).find((q) => !store.hasAttempts(q.id));
  if (!clean) throw new Error("all have attempts");
  await bank.deleteItem("question", clean.id);
  expect(live(await bank.getSet(demoSet.id)).some((q) => q.id === clean.id)).toBe(false);
});

test("exportYaml then importYaml round-trips the set", async () => {
  const before = await bank.getSet(demoSet.id);
  const text = await bank.exportYaml(demoSet.id);
  const after = await bank.importYaml(demoSet.id, text);
  expect(after).toEqual(before);
  expect(await bank.exportYaml(demoSet.id)).toBe(text);
});

test("importYaml with a changed prompt keeps the question id and bumps its version", async () => {
  const text = (await bank.exportYaml(demoSet.id)).replace(firstQuestion.prompt, "Changed prompt");
  const after = await bank.importYaml(demoSet.id, text);
  const q = live(after).find((x) => x.key === firstQuestion.key);
  expect(q?.id).toBe(firstQuestion.id);
  expect(q?.prompt).toBe("Changed prompt");
  expect(q?.version).toBe(firstQuestion.version + 1);
});

test("importYaml archives questions missing from the file and unarchives them when they return", async () => {
  const full = await bank.exportYaml(demoSet.id);
  const file = parseQuestionSetYaml(full);
  file.parts[0].topics[0].questions = file.parts[0].topics[0].questions.filter((q) => q.key !== "js-closures");
  const trimmed = stringifyQuestionSetFile(file);
  const partial = await bank.importYaml(demoSet.id, trimmed);
  expect(live(partial).find((q) => q.key === "js-closures")?.archived).toBe(true);
  const restored = await bank.importYaml(demoSet.id, full);
  expect(live(restored).find((q) => q.key === "js-closures")?.archived).toBe(false);
});

test("reorder sets positions to the given order", async () => {
  const topic = demoSet.parts[0].topics[0];
  const ids = topic.questions.map((q) => q.id).reverse();
  await bank.reorder("question", topic.id, ids);
  const set = await bank.getSet(demoSet.id);
  const reordered = set.parts[0].topics[0].questions;
  expect(reordered.map((q) => q.id)).toEqual(ids);
  expect(reordered.map((q) => q.position)).toEqual(ids.map((_, i) => i));
});

test("importYaml with a duplicate key throws and changes nothing", async () => {
  const before = await bank.getSet(demoSet.id);
  const file = toQuestionSetFile(demoSet);
  file.parts[0].topics[0].questions[1].key = file.parts[0].topics[0].questions[0].key;
  await expect(bank.importYaml(demoSet.id, stringifyQuestionSetFile(file))).rejects.toThrow("Duplicate key");
  expect(await bank.getSet(demoSet.id)).toEqual(before);
});

test("saveQuestion with an unknown id throws", async () => {
  await expect(
    bank.saveQuestion(firstQuestion.topicId, { id: "nope", prompt: "p", referenceAnswer: "a", keyPoints: [], kind: "technical" }),
  ).rejects.toThrow("Question not found: nope");
});

test("saveQuestion with a different topic moves the question to the end and bumps version", async () => {
  const target = demoSet.parts[0].topics[1];
  const moved = await bank.saveQuestion(target.id, {
    id: firstQuestion.id,
    prompt: firstQuestion.prompt,
    referenceAnswer: firstQuestion.referenceAnswer,
    keyPoints: firstQuestion.keyPoints,
    kind: firstQuestion.kind,
  });
  expect(moved.topicId).toBe(target.id);
  expect(moved.version).toBe(firstQuestion.version + 1);
  const set = await bank.getSet(demoSet.id);
  const questions = set.parts[0].topics[1].questions;
  expect(questions.at(-1)?.id).toBe(firstQuestion.id);
  expect(questions.at(-1)?.position).toBe(questions.length - 1);
  expect(set.parts[0].topics[0].questions.some((q) => q.id === firstQuestion.id)).toBe(false);
});

test("reorder with a duplicate id throws", async () => {
  const topic = demoSet.parts[0].topics[0];
  const [a, b] = topic.questions;
  await expect(bank.reorder("question", topic.id, [a.id, a.id, b.id])).rejects.toThrow("Duplicate id");
});
