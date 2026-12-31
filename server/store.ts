/** Everything is saved in one folder: a small database and the PDF files. */
import { mkdirSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

/** In the project folder when run from source, in the home folder when installed from npm, where updates replace the app folder. */
export const DATA = resolve(process.env.OPENSTUDY_DATA ?? (import.meta.filename.endsWith(".ts") ? join(import.meta.dirname, "../data") : join(homedir(), ".openstudy")));
export const STORES = ["courses", "docs", "marks", "questions", "cards", "exams", "chats"];
const FILES = join(DATA, "files");
mkdirSync(FILES, { recursive: true });
const db = new DatabaseSync(join(DATA, "openstudy.db"));
// "part_of" is the course a record belongs to, or the file for marks.
db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS items (store TEXT, id TEXT, part_of TEXT, json TEXT NOT NULL, PRIMARY KEY (store, id)); CREATE INDEX IF NOT EXISTS by_part ON items (store, part_of)");

const one = db.prepare("SELECT json FROM items WHERE store=? AND id=?"), some = db.prepare("SELECT id, json FROM items WHERE store=? AND part_of=?"), every = db.prepare("SELECT id, json FROM items WHERE store=?");
const save = db.prepare("INSERT INTO items VALUES (?,?,?,?) ON CONFLICT DO UPDATE SET part_of=excluded.part_of, json=excluded.json"), drop = db.prepare("DELETE FROM items WHERE store=? AND id=?"), dropPart = db.prepare("DELETE FROM items WHERE store=? AND part_of=?");

export const close = () => db.close();
export const fileOf = (id: string) => join(FILES, id + ".pdf");
export const get = (store: string, id: string) => (one.get(store, id)?.json as string | undefined) ?? null;
export const list = (store: string, part?: string) => "[" + (part === undefined ? every.all(store) : some.all(store, part)).map((r) => `[${JSON.stringify(r.id)},${r.json}]`).join() + "]";
export const put = (store: string, id: string, json: string) => { const v = JSON.parse(json); save.run(store, id, store === "marks" ? id.split(":")[0] : (v.courseId ?? id), json); };
function together(f: () => void) { db.exec("BEGIN IMMEDIATE"); try { f(); db.exec("COMMIT"); } catch (e) { db.exec("ROLLBACK"); throw e; } }

function dropDoc(id: string) { drop.run("docs", id); dropPart.run("marks", id); rmSync(fileOf(id), { force: true }); }
/** Deletes a record and everything that depends on it. */
export function remove(store: string, id: string) {
  together(() => {
    if (store === "courses") {
      for (const d of some.all("docs", id)) dropDoc(d.id as string);
      for (const s of ["questions", "cards", "exams", "chats"]) dropPart.run(s, id);
      drop.run("chats", id);
    }
    if (store === "docs") {
      const doc = JSON.parse(get("docs", id) ?? "null"), course = doc && JSON.parse(get("courses", doc.courseId) ?? "null");
      if (course) {
        const gone = new Set<string>();
        course.topics = course.topics.filter((t: any) => { t.refs = t.refs.filter((r: any) => r.doc !== id); if (!t.refs.length) gone.add(t.id); return t.refs.length; });
        put("courses", course.id, JSON.stringify(course));
        for (const s of ["questions", "cards"]) for (const q of some.all(s, course.id)) if (gone.has(JSON.parse(q.json as string).topicId)) drop.run(s, q.id as string);
      }
      dropDoc(id);
    }
    drop.run(store, id);
  });
}
