import { type DBSchema, openDB } from "idb";
import { useEffect, useState } from "react";
import type { ChatMsg, Course, Doc, Exam, PageMarks, Question } from "./types.ts";

interface Schema extends DBSchema {
  courses: { key: string; value: Course };
  docs: { key: string; value: Doc; indexes: { course: string } };
  files: { key: string; value: Blob };
  marks: { key: string; value: PageMarks };
  questions: { key: string; value: Question; indexes: { course: string } };
  exams: { key: string; value: Exam; indexes: { course: string } };
  chats: { key: string; value: ChatMsg[] };
  cache: { key: string; value: unknown };
}
export const db = openDB<Schema>("openstudy", 1, {
  upgrade(d) {
    for (const s of ["courses", "files", "marks", "chats", "cache"] as const) d.createObjectStore(s, s === "courses" ? { keyPath: "id" } : undefined);
    for (const s of ["docs", "questions", "exams"] as const) d.createObjectStore(s, { keyPath: "id" }).createIndex("course", "courseId");
  },
});
export const uid = () => crypto.randomUUID().slice(0, 13);

const bus = new EventTarget();
export const changed = () => bus.dispatchEvent(new Event("change"));
/** Runs a query and runs it again whenever stored data changes. Undefined while loading. */
export function useData<T>(query: () => Promise<T>, deps: unknown[]): T | undefined {
  const [v, set] = useState<T>();
  useEffect(() => {
    let live = true, n = 0;
    const run = () => { const m = ++n; void query().then((x) => live && m === n && set(() => x)); };
    run(); bus.addEventListener("change", run);
    return () => { live = false; bus.removeEventListener("change", run); };
  }, deps);
  return v;
}

export const getCourses = async () => (await (await db).getAll("courses")).sort((a, b) => b.createdAt - a.createdAt);
export const getCourse = async (id: string) => (await (await db).get("courses", id)) ?? null;
export const getDocs = async (course: string) => (await (await db).getAllFromIndex("docs", "course", course)).sort((a, b) => a.order - b.order);
export const getQuestions = async (course: string) => (await db).getAllFromIndex("questions", "course", course);
export const getExams = async (course: string) => (await (await db).getAllFromIndex("exams", "course", course)).sort((a, b) => b.createdAt - a.createdAt);
export async function put<S extends "courses" | "docs" | "questions" | "exams">(store: S, v: Schema[S]["value"]) { await (await db).put(store, v as any); changed(); }
/** Reads and writes in one transaction, so parallel jobs never overwrite each other. */
export async function edit<S extends "courses" | "docs" | "questions" | "exams">(store: S, id: string, f: (v: Schema[S]["value"]) => void) {
  const t = (await db).transaction(store as any, "readwrite"), v = await t.store.get(id);
  if (v) { f(v as any); await (t.store as any).put(v); }
  await t.done; changed();
}
export async function deleteDoc(id: string) {
  const d = await db, doc = await d.get("docs", id);
  if (!doc) return;
  const t = d.transaction(["docs", "files", "marks", "courses", "questions"] as const, "readwrite");
  await t.objectStore("docs").delete(id); await t.objectStore("files").delete(id);
  await t.objectStore("marks").delete(IDBKeyRange.bound(id + ":", id + ";"));
  const c = await t.objectStore("courses").get(doc.courseId);
  if (c) {
    const gone = new Set<string>();
    c.topics = c.topics.filter((x) => { x.refs = x.refs.filter((r) => r.doc !== id); if (!x.refs.length) gone.add(x.id); return x.refs.length; });
    await t.objectStore("courses").put(c);
    for (const q of await t.objectStore("questions").index("course").getAll(c.id)) if (gone.has(q.topicId)) await t.objectStore("questions").delete(q.id);
  }
  await t.done; changed();
}
export async function deleteCourse(id: string) {
  const d = await db;
  for (const x of await getDocs(id)) await deleteDoc(x.id);
  for (const s of ["questions", "exams"] as const) for (const k of await d.getAllKeysFromIndex(s, "course", id)) await d.delete(s, k);
  await d.delete("chats", id); await d.delete("courses", id); changed();
}

const b64 = async (b: Blob) => { const u = new Uint8Array(await b.arrayBuffer()); let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const KEPT = ["courses", "docs", "marks", "questions", "exams", "chats"] as const;
/** Everything except API keys. */
export async function backup(): Promise<Blob> {
  const d = await db, out: string[] = ['{"openstudy":1'];
  for (const s of KEPT) out.push(`,"${s}":${JSON.stringify((await d.getAllKeys(s)).length ? await Promise.all((await d.getAllKeys(s)).map(async (k) => [k, await d.get(s, k)])) : [])}`);
  out.push(',"files":[');
  const keys = await d.getAllKeys("files");
  for (const [i, k] of keys.entries()) out.push(`${i ? "," : ""}["${k}","${await b64((await d.get("files", k))!)}"]`);
  return new Blob([...out, "]}"], { type: "application/json" });
}
export async function restore(f: Blob) {
  let j: any;
  try { j = JSON.parse(await f.text()); } catch { j = null; }
  if (j?.openstudy !== 1 || ![...KEPT, "files"].every((s) => Array.isArray(j[s]))) throw new Error("This is not an OpenStudy backup.");
  const files = j.files.map(([k, v]: [string, string]) => [k, new Blob([Uint8Array.from(atob(v), (c) => c.charCodeAt(0))], { type: "application/pdf" })]);
  const t = (await db).transaction([...KEPT, "files"] as const, "readwrite");
  for (const s of KEPT) for (const [k, v] of j[s]) await (t.objectStore(s) as any).put(v, ["courses", "docs", "questions", "exams"].includes(s) ? undefined : k);
  for (const [k, v] of files) await t.objectStore("files").put(v, k);
  await t.done; changed();
}
