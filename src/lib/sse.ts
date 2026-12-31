import type { Chunk } from "../../worker/api.ts";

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
