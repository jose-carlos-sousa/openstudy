import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { type Server, createServer, request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "openstudy-test-"));
process.env.OPENSTUDY_DATA = dir;
const { handle } = await import("../server/api.ts"), { close } = await import("../server/store.ts");
let server: Server, base = "";
beforeAll(() => new Promise<void>((ok) => { server = createServer((q, s) => void handle(q, s).then((d) => d || s.writeHead(418).end())).listen(0, "127.0.0.1", () => { base = `http://127.0.0.1:${(server.address() as any).port}`; ok(); }); }));
afterAll(() => { server.close(); close(); rmSync(dir, { recursive: true, force: true }); });
const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = { Origin: base }) => { const r = await fetch(base + "/api/" + path, { method, headers, body: body instanceof Uint8Array ? (body as any) : body === undefined ? undefined : JSON.stringify(body) }); return { code: r.status, body: r.headers.get("content-type")?.includes("json") ? await r.json() : await r.text() }; };

test("deleting a file or course removes everything that depended on it", async () => {
  const ref = (doc: string) => ({ doc, page: 1 });
  await call("PUT", "data/courses/c", { id: "c", topics: [{ id: "t1", refs: [ref("a")] }, { id: "t2", refs: [ref("a"), ref("b")] }] });
  for (const id of ["a", "b"]) { await call("PUT", "data/docs/" + id, { id, courseId: "c" }); await call("PUT", "files/" + id, new TextEncoder().encode("%PDF-" + id)); await call("PUT", `data/marks/${id}:1`, { items: [], note: "é" }); }
  for (const t of ["t1", "t2"]) await call("PUT", "data/questions/q" + t, { id: "q" + t, courseId: "c", topicId: t });
  for (const t of ["t1", "t2"]) await call("PUT", "data/cards/k" + t, { id: "k" + t, courseId: "c", topicId: t });
  await call("PUT", "data/chats/c", []);
  expect((await call("GET", "data/marks?of=a")).body).toEqual([["a:1", { items: [], note: "é" }]]);
  expect((await call("GET", "files/a")).body).toBe("%PDF-a");
  await call("DELETE", "data/docs/a");
  expect((await call("GET", "data/courses/c")).body.topics).toEqual([{ id: "t2", refs: [ref("b")] }]);
  expect((await call("GET", "data/questions?of=c")).body.map((x: any) => x[0])).toEqual(["qt2"]);
  expect((await call("GET", "data/cards?of=c")).body.map((x: any) => x[0])).toEqual(["kt2"]);
  expect((await call("GET", "data/marks?of=a")).body).toEqual([]);
  expect([existsSync(join(dir, "files/a.pdf")), readFileSync(join(dir, "files/b.pdf"), "utf8")]).toEqual([false, "%PDF-b"]);
  await call("DELETE", "data/courses/c");
  for (const s of ["courses", "docs", "questions", "cards", "marks", "chats"]) expect((await call("GET", "data/" + s)).body).toEqual([]);
  expect(existsSync(join(dir, "files/b.pdf"))).toBe(false);
});
test("refuses other websites and odd input", async () => {
  expect((await call("PUT", "data/courses/x", {}, { Origin: "http://evil.com" })).code).toBe(403);
  expect((await call("PUT", "data/courses/x", {}, {})).code).toBe(403);
  expect((await call("GET", "data/courses", undefined, { Origin: "http://evil.com" })).code).toBe(403);
  const rebound = await new Promise((ok) => request(base + "/api/data/courses", { headers: { Host: "evil.com:80" } }, (r) => ok(r.statusCode)).end());
  expect(rebound).toBe(403);
  expect((await call("GET", "files/..%2Fopenstudy")).code).toBe(400);
  expect((await call("GET", "data/secrets")).code).toBe(404);
  expect((await call("PUT", "data/courses/x", new TextEncoder().encode("{bad"))).code).toBe(500);
  expect((await call("POST", "chat", { model: "x" })).code).toBe(400);
  expect((await call("POST", "convert?ext=.exe", {})).code).toBe(400);
});
