import "fake-indexeddb/auto";
import { expect, test, vi } from "vitest";
vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {} }));
vi.stubGlobal("localStorage", { getItem: () => null, setItem() {} });
vi.stubGlobal("addEventListener", () => {});
vi.mock("../src/lib/pdf.ts", () => ({ snapshot: vi.fn() }));
const { findJSON } = await import("../src/lib/llm.ts");
const { gradeExam, linkRefs, pagesOf, scored, total } = await import("../src/lib/generate.ts");
const { pick, readCatalog } = await import("../src/lib/models.ts");

const all = pagesOf([{ id: "a", texts: ["1", "2"] }, { id: "b", texts: ["3", "4", "5", "6", "7"] }] as any);
test("finds JSON inside prose, fences and strings with brackets", () => {
  expect(findJSON('Sure [1]! no\n```json\n{"a":"x } ] \\" y","b":[1]}\n```')).toEqual({ a: 'x } ] " y', b: [1] });
  expect(findJSON('```json\n{"a":"x } ] \\" y"}\n```')).toEqual({ a: 'x } ] " y' });
  expect(() => findJSON('{"a":')).toThrow();
});
test("slide citations map to file and page", () => {
  expect(linkRefs("x [[2]] y [[3, 4]] z [[99]]", all)).toBe("x [2](#ref/a/2) y [1](#ref/b/1) [2](#ref/b/2) z ");
  expect(linkRefs("[[3-7]]", all)).toBe("[1](#ref/b/1) [5](#ref/b/5)");
  expect(linkRefs("[[ex:a, ex:b]] and [1]", all)).toBe("[[ex:a, ex:b]] and [1]");
});
test("choice sections are marked with penalties and blanks", async () => {
  const it = (id: string) => ({ id, q: "", points: 2, refs: [], options: ["x", "y"], answer: 1 });
  const e: any = { sections: [{ kind: "choice", penalty: 0.5, items: [it("a"), it("b"), it("c")] }, { kind: "written", items: [{ id: "d", points: 4 }] }], answers: { a: 1, b: 0, d: "  " } };
  e.marks = await gradeExam(e);
  expect([e.marks.a.points, e.marks.b.points, e.marks.c.points, e.marks.d.points]).toEqual([2, -0.5, 0, 0]);
  expect([scored(e), total(e)]).toEqual([1.5, 10]);
});
test("catalog skips models that cannot chat, and a sensible default is picked", () => {
  const m = (id: string, o = {}) => ({ id, modalities: { input: ["text"], output: ["text"] }, ...o });
  const l = readCatalog("p", "P", { models: { a: m("text-embed-3"), b: m("old", { status: "deprecated" }), c: m("big"), d: m("deepseek-v4.1-flash", { reasoning_options: [{ values: ["low"] }] }) } });
  expect(l.map((x) => x.id)).toEqual(["big", "deepseek-v4.1-flash"]);
  const c = l.map((x) => ({ ...x, via: "key" as const }));
  expect(pick(c)?.id).toBe("deepseek-v4.1-flash"); expect(pick(c, c[0])?.id).toBe("big"); expect(pick([])).toBeUndefined(); expect(l[1].effort).toBe(true);
});

test("backup restores courses, files and marks, and deleting a file cleans up after it", async () => {
  const d = await import("../src/lib/db.ts"), db = await d.db;
  await d.put("courses", { id: "c", name: "C", createdAt: 1, topics: [{ id: "t1", name: "", summary: "", refs: [{ doc: "a", page: 1 }] }, { id: "t2", name: "", summary: "", refs: [{ doc: "a", page: 2 }, { doc: "b", page: 1 }] }] });
  for (const id of ["a", "b"]) { await d.put("docs", { id, courseId: "c", name: id, order: 0, texts: [], ratios: [] }); await db.put("files", new Blob(["%PDF-" + id]), id); await db.put("marks", { items: [], note: "n" }, id + ":1"); }
  for (const t of ["t1", "t2"]) await d.put("questions", { id: "q" + t, courseId: "c", topicId: t, q: "é", options: [], answer: 0, why: "", refs: [] });
  const file = await d.backup();
  await d.deleteDoc("a");
  expect((await d.getCourse("c"))!.topics.map((t) => t.id)).toEqual(["t2"]);
  expect((await d.getQuestions("c")).map((q) => q.id)).toEqual(["qt2"]);
  expect([await db.getAllKeys("files"), await db.getAllKeys("marks")]).toEqual([["b"], ["b:1"]]);
  await d.deleteCourse("c");
  expect(await db.count("questions")).toBe(0);
  await d.restore(file);
  expect((await d.getCourse("c"))!.topics.length).toBe(2);
  expect((await db.get("questions", "qt1"))!.q).toBe("é");
  expect(await db.getAllKeys("marks")).toEqual(["a:1", "b:1"]);
  await expect(d.restore(new Blob(["{}"]))).rejects.toThrow("not an OpenStudy backup");
});
