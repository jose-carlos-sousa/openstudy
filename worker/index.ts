import { Hono } from "hono";
import { type Chunk, type Message, checkRequest } from "./api.ts";
import { PROVIDERS, isHosted } from "./providers.ts";

// Requests only ever go to the hosts in providers.ts. The key is forwarded, never stored or logged.
const AGENT = "openstudy/0.1";
const MAX_BODY = 20_000_000;

const app = new Hono();

app.use("/api/*", async (c, next) => {
  const site = c.req.header("Sec-Fetch-Site");
  if (site && site !== "same-origin" && site !== "none") return c.json({ error: "Cross-site requests are not allowed." }, 403);
  await next();
  c.header("Cache-Control", "no-store");
});

app.post("/api/chat", async (c) => {
  const key = c.req.header("Authorization") ?? "";
  if (!/^Bearer [\x21-\x7e]{8,300}$/.test(key)) return c.json({ error: "Add your API key in Settings.", code: "key" }, 401);
  if (Number(c.req.header("Content-Length") ?? 0) > MAX_BODY) return c.json({ error: "That message is too large." }, 413);
  const req = checkRequest(await c.req.json().catch(() => null));
  if (!req || !isHosted(req.provider)) return c.json({ error: "Bad request." }, 400);
  const { base, name } = PROVIDERS[req.provider];

  const upstream = await fetch(`${base}/chat/completions`, {
    method: "POST",
    signal: c.req.raw.signal,
    headers: { Authorization: key, "Content-Type": "application/json", "User-Agent": AGENT, ...(req.provider.startsWith("opencode") ? { "x-opencode-session": req.session } : {}) },
    body: JSON.stringify({
      model: req.model, stream: true, messages: req.messages.map(toOpenAI), ...(req.effort ? { reasoning_effort: "low" } : {}),
      ...(req.provider === "anthropic" ? { max_tokens: 16000 } : {}),
    }),
  }).catch(() => null);
  if (!upstream) return c.json({ error: `Could not reach ${name}. Try again.` }, 502);
  if (!upstream.ok || !upstream.body) {
    const { message, code } = explain(name, upstream.status, await upstream.text().catch(() => ""));
    return c.json({ error: message, code }, code === "key" ? 401 : code === "limit" ? 429 : 502);
  }
  return new Response(upstream.body.pipeThrough(new TextDecoderStream()).pipeThrough(sseToChunks()).pipeThrough(new TextEncoderStream()), {
    headers: { "Content-Type": "application/x-ndjson" },
  });
});

app.all("/api/*", (c) => c.json({ error: "Not found." }, 404));

export default app;

function toOpenAI(m: Message) {
  if (typeof m.content === "string") return m;
  return { role: m.role, content: m.content.map((p) => (p.type === "text" ? p : { type: "image_url", image_url: { url: p.url } })) };
}

export function explain(name: string, status: number, body: string): { message: string; code?: "key" | "limit" } {
  let detail = "";
  try {
    let j = JSON.parse(body);
    if (Array.isArray(j)) j = j[0];
    detail = String(j.error?.message ?? (typeof j.error === "string" ? j.error : null) ?? j.message ?? j.detail ?? "").slice(0, 300);
  } catch { /* not JSON */ }
  if (status === 401 || (status === 400 && /api key/i.test(detail))) return { message: `${name} did not accept your key. Check it in Settings.`, code: "key" };
  if (status === 403) return { message: detail || "Your key does not cover this model. Pick another one.", code: "key" };
  if (status === 402 || status === 429) return { message: detail || `You have reached your ${name} limit. Try later or pick another model.`, code: "limit" };
  return { message: detail || `${name} returned an error (${status}). Try again or pick another model.` };
}

/** Turns OpenAI-style server-sent events into one JSON object per line. */
export function sseToChunks(): TransformStream<string, string> {
  let buf = "", finished = false;
  const line = (o: Chunk) => JSON.stringify(o) + "\n";
  const read = (l: string, out: TransformStreamDefaultController<string>) => {
    if (!l.startsWith("data:") || finished) return;
    const d = l.slice(5).trim();
    if (d === "[DONE]") { finished = true; out.enqueue(line({ done: true })); return; }
    let j: any;
    try { j = JSON.parse(d); } catch { return; }
    if (j.error) { finished = true; out.enqueue(line({ error: String(j.error.message ?? "The model stopped with an error.").slice(0, 300) })); return; }
    const c = j.choices?.[0];
    if (c?.delta?.content) out.enqueue(line({ text: c.delta.content }));
    else if (c?.delta?.reasoning_content || c?.delta?.reasoning) out.enqueue(line({ thinking: true }));
    if (c?.finish_reason === "length") { finished = true; out.enqueue(line({ error: "The answer was cut off because it got too long." })); }
    else if (c?.finish_reason) { finished = true; out.enqueue(line({ done: true })); }
  };
  return new TransformStream({
    transform(s, out) { buf += s; const ls = buf.split(/\r?\n/); buf = ls.pop()!; for (const l of ls) read(l, out); },
    flush(out) { read(buf, out); if (!finished) out.enqueue(line({ error: "The connection dropped before the answer finished." })); },
  });
}
