import { expect, test, vi } from "vitest";
vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {} }));
vi.stubGlobal("addEventListener", () => {});
vi.mock("../src/lib/pdf.ts", () => ({ snapshot: vi.fn() }));
const { findJSON } = await import("../src/lib/llm.ts");
const { gradeExam, linkRefs, mix, pagesOf, scored, total } = await import("../src/lib/generate.ts");
const { pick } = await import("../src/lib/models.ts");

const all = pagesOf([{ id: "a", texts: ["1", "2"] }, { id: "b", texts: ["3", "4", "5", "6", "7"] }] as any);
test("finds JSON inside prose, fences and strings with brackets", () => {
  expect(findJSON('Sure [1]! no\n```json\n{"a":"x } ] \\" y","b":[1]}\n```')).toEqual({ a: 'x } ] " y', b: [1] });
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
test("shuffles options, keeps the answer, and drops explanations that name a position", () => {
  const q = { options: ["a", "b", "c", "d"], answer: 0, why: "Domain types the subject. Option two swaps these roles; option four reverses both." };
  const all = Array.from({ length: 300 }, () => mix(q));
  expect(all.every((x) => x.options[x.answer] === "a" && [...x.options].sort().join("") === "abcd")).toBe(true);
  expect(new Set(all.map((x) => x.answer)).size).toBe(4);
  expect(all[0].why).toBe("Domain types the subject.");
  expect(mix({ ...q, why: "The optional clause keeps rows." }).why).toBe("The optional clause keeps rows.");
});
test("uses the chosen model, or a sensible default", () => {
  const m = (provider: string, id: string, images = false): any => ({ provider, id, images }), l = [m("p", "big"), m("q", "x/deepseek-v4.1-flash", true)];
  expect(pick(l)?.provider).toBe("q"); expect(pick(l, { provider: "p", id: "big" })?.id).toBe("big"); expect(pick(l, { provider: "p", id: "gone" })?.provider).toBe("q"); expect(pick([])).toBeUndefined();
});
test("known cards wait longer each time, forgotten ones start over", async () => {
  const { daysAway, grade, isDue } = await import("../src/lib/cards.ts");
  let now = new Date(2027, 0, 5, 23, 30).getTime(), c: any = {};
  const waits = [1, 2, 3, 4, 5, 6].map(() => { c = { ...c, ...grade(c, true, now) }; const d = daysAway(c.due, now); expect(isDue(c, now)).toBe(false); now = c.due + 3_600_000; return d; });
  expect(waits).toEqual([1, 3, 7, 16, 35, 35]);
  c = { ...c, ...grade(c, true, now) }; expect(grade(c, true, now)).toEqual({ box: c.box, due: c.due }); // early practice changes nothing
  c = { ...c, ...grade(c, false, now) }; expect([c.box, isDue(c, now)]).toEqual([0, true]);
  expect(daysAway(grade(c, true, now).due!, now)).toBe(1);
});
