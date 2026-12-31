import { expect, test, vi } from "vitest";
import { sseToChunks } from "../src/lib/sse.ts";
import app, { explain } from "../worker/index.ts";

const req = { provider: "opencode-go", model: "m", effort: true, session: "abcdefgh1234", messages: [{ role: "user", content: [{ type: "text", text: "hi" }, { type: "image", url: "data:image/jpeg;base64,AA" }] }] };
const post = (body: unknown, headers: Record<string, string> = {}) =>
  app.request("/api/chat", { method: "POST", body: JSON.stringify(body), headers: { Authorization: "Bearer secret-key-1", "Content-Type": "application/json", ...headers } });
const run = async (parts: string[]) => {
  const s = new ReadableStream<string>({ start(c) { parts.forEach((p) => c.enqueue(p)); c.close(); } });
  let out = ""; for await (const x of s.pipeThrough(sseToChunks()) as any) out += x;
  return out.trim().split("\n").map((l) => JSON.parse(l));
};

test("streams text split across network chunks and ends once", async () => {
  expect(await run(['data: {"choices":[{"delta":{"reasoning_content":"hm"}}]}\n\nda', 'ta: {"choices":[{"delta":{"content":"olá"}}]}\r\n', 'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n']))
    .toEqual([{ thinking: true }, { text: "olá" }, { done: true }]);
});
test("reports dropped, cut-off and failed streams", async () => {
  expect((await run(['data: {"choices":[{"delta":{"content":"a"}}]}\n'])).at(-1).error).toMatch(/dropped/);
  expect((await run(['data: {"choices":[{"delta":{},"finish_reason":"length"}]}\n'])).at(-1).error).toMatch(/cut off/);
  expect(await run(['data: {"error":{"message":"overloaded"}}\n'])).toEqual([{ error: "overloaded" }]);
});
test("forwards the key only to the chosen provider", async () => {
  const f = vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response('data: {"choices":[{"delta":{"content":"ok"}}]}\ndata: [DONE]\n'));
  const r = await post(req);
  expect(await r.text()).toContain('"content":"ok"');
  const [url, init] = f.mock.calls[0] as [string, any];
  expect(url).toBe("https://opencode.ai/inference/go/openai/v1/chat/completions");
  expect(init.headers).toMatchObject({ Authorization: "Bearer secret-key-1", "User-Agent": "openstudy/0.1", "x-opencode-session": "abcdefgh1234" });
  expect(JSON.parse(init.body)).toMatchObject({ model: "m", stream: true, reasoning_effort: "low", messages: [{ content: [{ type: "text" }, { type: "image_url", image_url: { url: "data:image/jpeg;base64,AA" } }] }] });
  await post({ ...req, provider: "openai" });
  expect((f.mock.calls[1] as any)[1].headers).not.toHaveProperty("x-opencode-session");
  f.mockRestore();
});
test("rejects bad input without calling anyone", async () => {
  const f = vi.spyOn(globalThis, "fetch");
  expect((await post({ ...req, provider: "https://evil.com" })).status).toBe(400);
  expect((await post({ ...req, provider: "constructor" })).status).toBe(400);
  expect((await post({ ...req, messages: [{ role: "user", content: [{ type: "image", url: "https://x/y.jpg" }] }] })).status).toBe(400);
  expect((await post(req, { Authorization: "" })).status).toBe(401);
  expect((await post(req, { "Sec-Fetch-Site": "cross-site" })).status).toBe(403);
  expect(f).not.toHaveBeenCalled(); f.mockRestore();
});
test("explains provider errors", () => {
  expect(explain("Google Gemini", 400, '[{"error":{"message":"Please pass a valid API key"}}]').code).toBe("key");
  expect(explain("xAI", 429, "").message).toMatch(/xAI limit/);
  expect(explain("OpenAI", 500, "<html>").message).toMatch(/500/);
});
