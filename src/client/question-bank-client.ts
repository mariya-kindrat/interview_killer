import type { Question, QuestionSet, Part, Topic } from "@/domain/types";

export type ItemKind = "part" | "topic" | "question";

export interface QuestionInput {
  id?: string;
  /** Stable key used by YAML import; generated for a new question when missing. */
  key?: string;
  prompt: string;
  referenceAnswer: string;
  keyPoints: string[];
  kind: Question["kind"];
}

/** Thrown by `deleteItem` when the item, or anything under it, has attempts. The UI offers Archive instead. */
export class HasHistoryError extends Error {
  constructor(
    readonly kind: ItemKind,
    readonly id: string,
  ) {
    super(`The ${kind} has practice history and cannot be deleted`);
    this.name = "HasHistoryError";
  }
}

export interface QuestionBankClient {
  listSets(): Promise<QuestionSet[]>;
  getSet(id: string): Promise<QuestionSet>;
  savePart(setId: string, p: { id?: string; title: string }): Promise<Part>;
  saveTopic(partId: string, t: { id?: string; title: string }): Promise<Topic>;
  saveQuestion(topicId: string, q: QuestionInput): Promise<Question>;
  /** Archiving a part or topic hides everything under it from practice; children keep their own archived flag. */
  archiveItem(kind: ItemKind, id: string): Promise<void>;
  deleteItem(kind: ItemKind, id: string): Promise<void>;
  /** `parentId` is the set for parts, the part for topics, the topic for questions. */
  reorder(kind: ItemKind, parentId: string, orderedIds: string[]): Promise<void>;
  importYaml(setId: string, text: string): Promise<QuestionSet>;
  exportYaml(setId: string): Promise<string>;
}
