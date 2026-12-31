import type { z } from "zod";
import type { ChatRequest, Chunk, Message } from "../../worker/api.ts";
import { type Choosable, currentModel } from "./models.ts";
import { settings } from "./settings.ts";
import { sseToChunks } from "./sse.ts";

export class AIError extends Error { constructor(message: string, public code?: "key" | "limit" | "format") { super(message); } }

export async function complete(messages: Message[], o: { signal?: AbortSignal; model?: Choosable; session?: string; onText?: (all: string) => void } = {}): Promise<string> {
  const m = o.model ?? (await currentModel());
  if (!m) throw new AIError("Connect an AI model in Settings first.", "key");
  const body: ChatRequest = { provider: m.provider, model: m.id, effort: m.effort, session: o.session ?? crypto.randomUUID(), messages };
  let r: Response;
  try {
    r = await fetch(m.via === "local" ? "/local/chat" : "/api/chat", {
      method: "POST", signal: o.signal, body: JSON.stringify(body),
      headers: { "Content-Type": "application/json", ...(m.via === "key" ? { Authorization: `Bearer ${settings().keys[m.provider]}` } : {}) },
    });
  } catch (e) { if (o.signal?.aborted) throw e; throw new AIError("No connection. Check your internet and try again."); }
  if (!r.ok || !r.body) { const j = await r.json().catch(() => ({})); throw new AIError(j.error ?? `Request failed (${r.status}).`, j.code); }
  let buf = "", text = "", done = false;
  const lines = r.body.pipeThrough(new TextDecoderStream()), reader = (m.via === "local" ? lines : lines.pipeThrough(sseToChunks())).getReader();
  for (;;) {
    const x = await reader.read();
    if (x.done) break;
    buf += x.value; const ls = buf.split("\n"); buf = ls.pop()!;
    for (const l of ls) {
      const c = JSON.parse(l) as Chunk;
      if ("error" in c) throw new AIError(c.error, c.code);
      if ("text" in c) { text += c.text; o.onText?.(text); }
      if ("done" in c) done = true;
    }
  }
  if (!done) throw new AIError("The connection dropped before the answer finished.");
  if (!text.trim()) throw new AIError("The model sent an empty answer. Try again or pick another model.");
  return text;
}

/** Finds the JSON value in a reply that may have prose or code fences around it. */
export function findJSON(t: string): unknown {
  let best: { v: unknown; size: number } | undefined;
  for (let i = t.search(/[[{]/); i >= 0 && i < t.length; ) {
    let depth = 0, str = false, end = -1;
    for (let j = i; j < t.length; j++) {
      const c = t[j];
      if (str) { if (c === "\\") j++; else if (c === '"') str = false; }
      else if (c === '"') str = true;
      else if (c === "{" || c === "[") depth++;
      else if ((c === "}" || c === "]") && --depth === 0) { end = j; break; }
    }
    if (end > 0) try { const v = JSON.parse(t.slice(i, end + 1)); if (!best || end - i > best.size) best = { v, size: end - i }; i = end; } catch { /* try the next bracket */ }
    const n = t.slice(i + 1).search(/[[{]/);
    if (n < 0) break;
    i += n + 1;
  }
  if (best) return best.v;
  throw new Error("no valid JSON found");
}

/** Asks for JSON and checks its shape. Tells the model what was wrong and retries once. */
export async function ask<T>(schema: z.ZodType<T>, system: string, user: Message["content"], o: { signal?: AbortSignal; model?: Choosable } = {}): Promise<T> {
  const msgs: Message[] = [{ role: "system", content: system + "\n\nReply with one JSON value only: no commentary and no code fence. Escape line breaks inside strings as \\n." }, { role: "user", content: user }];
  for (let i = 0; ; i++) {
    const t = await complete(msgs, o);
    let why: string;
    try { const r = schema.safeParse(findJSON(t)); if (r.success) return r.data; why = r.error.issues.slice(0, 5).map((x) => `${x.path.join(".")}: ${x.message}`).join("; "); } catch (e) { why = (e as Error).message; }
    if (i) throw new AIError("The model did not answer in the expected format. Try again or pick a stronger model.", "format");
    msgs.push({ role: "assistant", content: t.slice(0, 20000) }, { role: "user", content: `That could not be used (${why}). Send the corrected JSON only.` });
  }
}
