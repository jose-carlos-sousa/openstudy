import { tx } from "./i18n.ts";
import { useEffect, useState } from "react";
import type { ChatMsg, Course, Doc, Exam, Flashcard, PageMarks, Question } from "./types.ts";

interface Stores { courses: Course; docs: Doc; questions: Question; cards: Flashcard; exams: Exam; marks: PageMarks; chats: ChatMsg[] }
type Store = keyof Stores;
export const uid = () => crypto.randomUUID().slice(0, 13);

const bus = new EventTarget();
export const changed = () => bus.dispatchEvent(new Event("change"));
/** Runs a query and runs it again whenever saved data changes. Undefined while loading. */
export function useData<T>(query: () => Promise<T>, deps: unknown[]): T | undefined {
  const [v, set] = useState<T>();
  useEffect(() => {
    let live = true, n = 0;
    const run = () => { const m = ++n; query().then((x) => live && m === n && set(() => x), console.error); };
    run(); bus.addEventListener("change", run);
    return () => { live = false; bus.removeEventListener("change", run); };
  }, deps);
  return v;
}

export async function api<T = unknown>(path: string, init?: RequestInit): Promise<T> {
  let r: Response;
  try { r = await fetch("/api/" + path, init); } catch (e) { if (init?.signal?.aborted) throw e; throw new Error(tx("OpenStudy is not running. Start it again with npm start.")); }
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? tx("Request failed ({n}).", { n: r.status }));
  return r.headers.get("Content-Type")?.includes("json") ? r.json() : (r.blob() as T);
}
export const get = <S extends Store>(s: S, id: string) => api<Stores[S] | null>(`data/${s}/${id}`);
export const list = <S extends Store>(s: S, of?: string) => api<[string, Stores[S]][]>(`data/${s}${of ? `?of=${of}` : ""}`);

// Writes to one record happen in order, so a slow save never overwrites a newer one.
const queues = new Map<string, Promise<unknown>>();
function inOrder<T>(key: string, f: () => Promise<T>): Promise<T> { const p = (queues.get(key) ?? Promise.resolve()).catch(() => {}).then(f); queues.set(key, p); void p.catch(() => {}).then(() => { if (queues.get(key) === p) queues.delete(key); }); return p; }
const write = (s: Store, id: string, v: unknown) => api(`data/${s}/${id}`, { method: "PUT", body: JSON.stringify(v) });
export const put = <S extends Store>(s: S, id: string, v: Stores[S], quiet = false) => inOrder(`${s}/${id}`, () => write(s, id, v)).then(() => { if (!quiet) changed(); });
export const edit = <S extends Store>(s: S, id: string, f: (v: Stores[S]) => void, quiet = false) => inOrder(`${s}/${id}`, async () => { const v = await get(s, id); if (v) { f(v); await write(s, id, v); } }).then(() => { if (!quiet) changed(); });
export const remove = (s: Store, id: string) => inOrder(`${s}/${id}`, () => api(`data/${s}/${id}`, { method: "DELETE" })).then(changed);

const values = <T,>(l: [string, T][]) => l.map((x) => x[1]);
export const getCourses = async () => values(await list("courses")).sort((a, b) => b.createdAt - a.createdAt);
export const getCourse = (id: string) => get("courses", id);
export const getDocs = async (course: string) => values(await list("docs", course)).sort((a, b) => a.order - b.order);
export const getQuestions = async (course: string) => values(await list("questions", course));
export const getCards = async (course: string) => values(await list("cards", course));
export const getExams = async (course: string) => values(await list("exams", course)).sort((a, b) => b.createdAt - a.createdAt);
