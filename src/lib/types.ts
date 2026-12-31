export interface Ref { doc: string; page: number }
export interface Topic { id: string; name: string; summary: string; refs: Ref[]; notes?: string; asked?: boolean; carded?: boolean }
export interface Course { id: string; name: string; createdAt: number; topics: Topic[]; examFormat?: string }
export interface Doc {
  id: string; courseId: string; name: string; order: number;
  texts: string[];
  /** height / width of each page */
  ratios: number[];
  /** pages whose image has been read by a model */
  read?: number[];
  planned?: boolean;
}
export interface Question { id: string; courseId: string; topicId: string; q: string; options: string[]; answer: number; why: string; refs: Ref[]; last?: 0 | 1 }
/** box: how many times in a row it was known. due: when to show it again. Neither is set on a new card. */
export interface Flashcard { id: string; courseId: string; topicId: string; front: string; back: string; refs: Ref[]; box?: number; due?: number }
export interface Stroke { k: "p" | "h"; c: string; s: number; a: number[] }
export interface TextNote { k: "t"; c: string; s: number; x: number; y: number; v: string }
export type Mark = Stroke | TextNote;
/** Drawings use a page width of 1000 units. */
export interface PageMarks { items: Mark[]; note: string }
export interface ExamItem { id: string; q: string; points: number; refs: Ref[]; options?: string[]; answer?: number; why?: string; model?: string; guide?: string }
export interface ExamSection { title: string; kind: "choice" | "written"; penalty: number; scenario?: string; items: ExamItem[] }
export interface Exam {
  id: string; courseId: string; createdAt: number; title: string; minutes: number;
  sections: ExamSection[]; answers: Record<string, number | string>;
  startedAt?: number; submittedAt?: number; marks?: Record<string, { points: number; feedback: string }>;
}
export interface ChatMsg { me: boolean; text: string; about?: string; error?: string }
