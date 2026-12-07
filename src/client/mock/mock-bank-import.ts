import type { QuestionInput } from "@/client/question-bank-client";
import type { Part, Question, QuestionSet, QuestionSetFile, Topic } from "@/domain/types";

export interface Item {
  id: string;
  position: number;
  archived: boolean;
}

export const newId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;
export const topicsOf = (set: QuestionSet) => set.parts.flatMap((p) => p.topics);
export const questionsOf = (set: QuestionSet) => topicsOf(set).flatMap((t) => t.questions);

/** Renumbers `list`: `first` in the given order, then the rest in their old order. */
export function place<T extends Item>(list: T[], first: T[]) {
  const rest = list.filter((x) => !first.includes(x)).sort((a, b) => a.position - b.position);
  [...first, ...rest].forEach((x, i) => (x.position = i));
  list.sort((a, b) => a.position - b.position);
}

function sameContent(q: Question, input: QuestionInput, topicId: string) {
  return (
    q.prompt === input.prompt &&
    q.referenceAnswer === input.referenceAnswer &&
    q.kind === input.kind &&
    q.topicId === topicId &&
    JSON.stringify(q.keyPoints) === JSON.stringify(input.keyPoints)
  );
}

export function uniqueKey(set: QuestionSet): string {
  const taken = new Set(questionsOf(set).map((q) => q.key));
  let key: string;
  do key = `q-${crypto.randomUUID().slice(0, 8)}`;
  while (taken.has(key));
  return key;
}

/** Applies a parsed file to `set` in place. Matching rules: parts and topics by title, questions by key. Missing items are archived. */
export function applyFile(set: QuestionSet, file: QuestionSetFile) {
  const byKey = new Map(questionsOf(set).map((q) => [q.key, q]));
  const parts: Part[] = [];
  const topics = new Map<string, Topic[]>();
  const questions = new Map<string, Question[]>();
  set.title = file.title;
  for (const fp of file.parts) {
    let part = set.parts.find((p) => p.title === fp.title && !parts.includes(p));
    if (!part) {
      part = { id: newId("p"), setId: set.id, title: fp.title, position: 0, archived: false, topics: [] };
      set.parts.push(part);
    }
    parts.push(part);
    const partTopics: Topic[] = [];
    topics.set(part.id, partTopics);
    for (const ft of fp.topics) {
      let topic = part.topics.find((t) => t.title === ft.title && !partTopics.includes(t));
      if (!topic) {
        topic = { id: newId("t"), partId: part.id, title: ft.title, position: 0, archived: false, questions: [] };
        part.topics.push(topic);
      }
      partTopics.push(topic);
      const topicQuestions: Question[] = [];
      questions.set(topic.id, topicQuestions);
      for (const fq of ft.questions) {
        const existing = byKey.get(fq.key);
        const changed = existing && !sameContent(existing, fq, topic.id);
        if (existing && existing.topicId !== topic.id) {
          const from = topicsOf(set).find((t) => t.id === existing.topicId);
          if (from) from.questions = from.questions.filter((q) => q !== existing);
          topic.questions.push(existing);
        }
        const q: Question = existing ?? { ...fq, id: newId("q"), topicId: topic.id, position: 0, archived: false, version: 0 };
        Object.assign(q, fq, { topicId: topic.id, archived: false });
        if (!existing || changed) q.version += 1;
        if (!existing) topic.questions.push(q);
        topicQuestions.push(q);
      }
    }
  }
  for (const p of set.parts) p.archived = !parts.includes(p);
  place(set.parts, parts);
  for (const p of set.parts) {
    const matched = topics.get(p.id) ?? [];
    for (const t of p.topics) t.archived = !matched.includes(t);
    place(p.topics, matched);
    for (const t of p.topics) {
      const matchedQs = questions.get(t.id) ?? [];
      for (const q of t.questions) q.archived = !matchedQs.includes(q);
      place(t.questions, matchedQs);
    }
  }
}
