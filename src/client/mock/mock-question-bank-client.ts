import { demoSet } from "@/client/mock/demo-set";
import type { MockStore } from "@/client/mock/mock-store";
import { HasHistoryError } from "@/client/question-bank-client";
import type { ItemKind, QuestionBankClient } from "@/client/question-bank-client";
import { applyFile, newId, place, questionsOf, topicsOf, uniqueKey } from "@/client/mock/mock-bank-import";
import type { Item } from "@/client/mock/mock-bank-import";
import {
  parseQuestionSetYaml,
  stringifyQuestionSetFile,
  toQuestionSetFile,
} from "@/domain/question-set-file";
import type { Part, Question, QuestionSet, Topic } from "@/domain/types";

export interface MockBankOptions {
  seed?: QuestionSet[];
  store?: MockStore;
}

/** In-memory question bank. Does not enforce `editable` (no auth in Phase 1). */
export function createMockQuestionBankClient(opts: MockBankOptions = {}): QuestionBankClient {
  const sets = structuredClone(opts.seed ?? [demoSet]);
  const hasAttempts = (id: string) => opts.store?.hasAttempts(id) ?? false;

  const getSetRef = (id: string) => {
    const set = sets.find((s) => s.id === id);
    if (!set) throw new Error(`Question set not found: ${id}`);
    return set;
  };
  const partRef = (id: string) => sets.flatMap((s) => s.parts).find((p) => p.id === id);
  const topicRef = (id: string) => sets.flatMap(topicsOf).find((t) => t.id === id);
  const questionRef = (id: string) => sets.flatMap(questionsOf).find((q) => q.id === id);
  const listFor = (kind: ItemKind, parentId: string): Item[] => {
    const parent = kind === "part" ? getSetRef(parentId) : kind === "topic" ? partRef(parentId) : topicRef(parentId);
    if (!parent) throw new Error(`Parent not found: ${parentId}`);
    return "parts" in parent ? parent.parts : "topics" in parent ? parent.topics : parent.questions;
  };
  const itemRef = (kind: ItemKind, id: string) => {
    const item = { part: partRef, topic: topicRef, question: questionRef }[kind](id);
    if (!item) throw new Error(`${kind} not found: ${id}`);
    return item;
  };
  const questionsUnder = (item: Part | Topic | Question): Question[] =>
    "topics" in item ? item.topics.flatMap((t) => t.questions) : "questions" in item ? item.questions : [item];

  const append = <T extends Item>(list: T[], item: T) => {
    item.position = list.length;
    list.push(item);
    return item;
  };

  return {
    async listSets() {
      return structuredClone(sets);
    },
    async getSet(id) {
      return structuredClone(getSetRef(id));
    },
    async savePart(setId, p) {
      const set = getSetRef(setId);
      const existing = p.id ? partRef(p.id) : undefined;
      if (existing) existing.title = p.title;
      const part = existing ?? append(set.parts, { id: newId("p"), setId, title: p.title, position: 0, archived: false, topics: [] });
      return structuredClone(part);
    },
    async saveTopic(partId, t) {
      const part = partRef(partId);
      if (!part) throw new Error(`Part not found: ${partId}`);
      const existing = t.id ? topicRef(t.id) : undefined;
      if (existing) existing.title = t.title;
      const topic = existing ?? append(part.topics, { id: newId("t"), partId, title: t.title, position: 0, archived: false, questions: [] });
      return structuredClone(topic);
    },
    async saveQuestion(topicId, input) {
      const topic = topicRef(topicId);
      if (!topic) throw new Error(`Topic not found: ${topicId}`);
      const { prompt, referenceAnswer, keyPoints, kind } = input;
      if (input.id) {
        const existing = questionRef(input.id);
        if (!existing) throw new Error(`Question not found: ${input.id}`);
        if (existing.topicId !== topicId) {
          const from = topicRef(existing.topicId);
          if (from) from.questions.splice(from.questions.indexOf(existing), 1);
          existing.topicId = topicId;
          append(topic.questions, existing);
        }
        Object.assign(existing, { prompt, referenceAnswer, keyPoints, kind, version: existing.version + 1 });
        return structuredClone(existing);
      }
      const set = sets.find((s) => topicsOf(s).includes(topic));
      const key = input.key ?? uniqueKey(set as QuestionSet);
      const q = append(topic.questions, { id: newId("q"), key, topicId, prompt, referenceAnswer, keyPoints, kind, position: 0, archived: false, version: 1 });
      return structuredClone(q);
    },
    async archiveItem(kind, id) {
      itemRef(kind, id).archived = true;
    },
    async deleteItem(kind, id) {
      const item = itemRef(kind, id);
      if (questionsUnder(item).some((q) => hasAttempts(q.id))) throw new HasHistoryError(kind, id);
      const parentId = "topicId" in item ? item.topicId : "partId" in item ? item.partId : item.setId;
      const list = listFor(kind, parentId);
      list.splice(list.indexOf(item), 1);
    },
    async reorder(kind, parentId, orderedIds) {
      const list = listFor(kind, parentId);
      if (new Set(orderedIds).size !== orderedIds.length) throw new Error(`Duplicate id in order for ${kind}`);
      const first = orderedIds.map((id) => {
        const item = list.find((x) => x.id === id);
        if (!item) throw new Error(`${kind} not in parent: ${id}`);
        return item;
      });
      place(list, first);
    },
    async importYaml(setId, text) {
      const set = getSetRef(setId);
      applyFile(set, parseQuestionSetYaml(text));
      return structuredClone(set);
    },
    async exportYaml(setId) {
      return stringifyQuestionSetFile(toQuestionSetFile(getSetRef(setId)));
    },
  };
}
