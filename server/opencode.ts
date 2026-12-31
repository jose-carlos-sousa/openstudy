/**
 * Runs `opencode serve` in the background and sends it chat requests. OpenCode holds the
 * logins; this app never reads them. Every tool is denied, so models can only answer.
 */
import type { ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { lstatSync, mkdirSync, readFileSync } from "node:fs";
import type { ServerResponse } from "node:http";
import { createServer } from "node:net";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { parse } from "jsonc-parser";
import { type Chunk, type Model, checkRequest } from "../shared/api.ts";
import * as programs from "./programs.ts";

const WORK = join(tmpdir(), `openstudy-${process.getuid?.() ?? "user"}`); // empty, so OpenCode has no project to look at
const password = randomBytes(24).toString("base64url");
let child: ChildProcess | null = null, port = 0, starting: Promise<void> | null = null;
const listeners = new Map<string, (type: string, p: any) => void>();

const call = (method: string, path: string, body?: unknown, signal: AbortSignal | undefined = AbortSignal.timeout(20_000)) =>
  fetch(`http://127.0.0.1:${port}${path}`, {
    method, signal, body: body === undefined ? undefined : JSON.stringify(body),
    headers: { Authorization: "Basic " + Buffer.from(`opencode:${password}`).toString("base64"), "Content-Type": "application/json" },
  });

function start() {
  if (starting && (!child || child.exitCode === null)) return starting;
  return (starting = (async () => {
    const bin = programs.opencode();
    if (!bin) throw new Error("OpenCode is not installed on this computer.");
    mkdirSync(join(WORK, "config"), { recursive: true, mode: 0o700 });
    const st = lstatSync(WORK);
    if (!st.isDirectory() || (process.getuid && st.uid !== process.getuid())) throw new Error(`${WORK} belongs to someone else.`);
    port = await new Promise<number>((ok) => { const s = createServer().listen(0, "127.0.0.1", () => { const p = (s.address() as any).port; s.close(() => ok(p)); }); });
    // Keep the user's own providers, drop everything else (MCP servers, plugins, instructions).
    let provider: unknown;
    for (const f of ["opencode.jsonc", "opencode.json"]) try { provider ??= parse(readFileSync(join(homedir(), ".config/opencode", f), "utf8"))?.provider; } catch { /* none */ }
    const deny = { "*": "deny" };
    const { OPENCODE_SERVER_USERNAME: _, ...env } = process.env;
    child = programs.start(bin, ["serve", "--pure", "--hostname", "127.0.0.1", "--port", String(port)], {
      cwd: WORK, stdio: "ignore",
      env: { ...env, XDG_CONFIG_HOME: join(WORK, "config"), OPENCODE_SERVER_PASSWORD: password, OPENCODE_DISABLE_CLAUDE_CODE: "1", OPENCODE_DISABLE_AUTOUPDATE: "1",
        OPENCODE_CONFIG_CONTENT: JSON.stringify({ share: "disabled", permission: deny, ...(provider ? { provider } : {}), agent: { study: { mode: "primary", prompt: "Follow the instructions in the message.", permission: deny } } }) },
    });
    for (let i = 0; i < 80 && child.exitCode === null; i++) {
      if (await call("GET", "/session", undefined, AbortSignal.timeout(3000)).then((r) => r.ok, () => false)) { await new Promise<void>((ready) => void listen(child!, ready)); return; }
      await new Promise((r) => setTimeout(r, 250));
    }
    stop();
    throw new Error("OpenCode did not start.");
  })().catch((e) => { starting = null; throw e; }));
}
export function stop() { programs.end(child); child = null; starting = null; }

/** One event stream shared by all requests. */
async function listen(mine: ChildProcess, ready: () => void) {
  while (child === mine && mine.exitCode === null) {
    try {
      const r = await call("GET", "/event", undefined, new AbortController().signal);
      let buf = "";
      for await (const s of r.body!.pipeThrough(new TextDecoderStream()) as any as AsyncIterable<string>) {
        buf += s; const ls = buf.split("\n"); buf = ls.pop()!;
        for (const l of ls) if (l.startsWith("data:")) { const e = JSON.parse(l.slice(5)); ready(); /* the first event is "connected"; replies before it would be lost */ listeners.get(e.properties?.sessionID)?.(e.type, e.properties); }
      }
    } catch { await new Promise((r) => setTimeout(r, 300)); }
    for (const f of [...listeners.values()]) f("session.error", { error: { data: { message: "The connection to OpenCode dropped. Try again." } } });
  }
  ready();
}

export async function chat(raw: string, res: ServerResponse) {
  let body; try { body = checkRequest(JSON.parse(raw)); } catch { body = null; }
  if (!body) { res.writeHead(400, { "Content-Type": "application/json" }).end('{"error":"Bad request."}'); return; }
  await start();
  const { id } = await (await call("POST", "/session", { title: "OpenStudy" })).json() as { id: string };
  res.writeHead(200, { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" });
  const send = (o: Chunk) => res.write(JSON.stringify(o) + "\n");
  const system = body.messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
  const turns = body.messages.filter((m) => m.role !== "system"), last = turns.pop()!;
  const plain = (c: typeof last.content) => (typeof c === "string" ? c : c.map((p) => (p.type === "text" ? p.text : "[image]")).join("\n"));
  const parts: any[] = [];
  if (turns.length) parts.push({ type: "text", text: "Conversation so far:\n" + turns.map((m) => `${m.role === "user" ? "Student" : "You"}: ${plain(m.content)}`).join("\n\n") + "\n\nNew message:" });
  for (const p of typeof last.content === "string" ? [{ type: "text" as const, text: last.content }] : last.content)
    parts.push(p.type === "text" ? p : { type: "file", mime: "image/jpeg", filename: "slide.jpg", url: p.url });
  const kinds = new Map<string, string>();
  let ended = false;
  await new Promise<void>((finish) => {
    const end = (o?: Chunk) => { if (ended) return; ended = true; if (o) send(o); finish(); };
    const timer = setTimeout(() => { void call("POST", `/session/${id}/abort`, {}).catch(() => {}); end({ error: "The model took too long. Try again or pick a faster one." }); }, 600_000);
    res.on("close", () => { clearTimeout(timer); if (!ended) { void call("POST", `/session/${id}/abort`, {}).catch(() => {}); end(); } });
    listeners.set(id, (type, p) => {
      if (type === "message.part.updated") kinds.set(p.part.id, p.part.type);
      else if (type === "message.part.delta" && p.field === "text") send(kinds.get(p.partID) === "text" ? { text: p.delta } : { thinking: true });
      else if (type === "session.error") end({ error: String(p.error?.data?.message ?? p.error?.name ?? "The model stopped with an error.").slice(0, 300) });
      else if (type === "session.status" && p.status?.type === "retry") {
        // OpenCode retries by itself. Short waits are fine; a used-up limit is not worth waiting for.
        const wait = (p.status.next ?? 0) - Date.now(), free = p.status.action?.reason === "free_tier_limit";
        if (!free && wait < 20_000 && p.status.attempt < 4) return;
        // The time given for free models is not reliable, so it is left out.
        const mins = Math.ceil(wait / 60_000), when = free || wait < 60_000 ? "" : mins < 90 ? ` It should work again in about ${mins} minutes.` : ` It should work again in about ${Math.round(mins / 60)} hours.`;
        void call("POST", `/session/${id}/abort`, {}).catch(() => {});
        end({ error: (free ? "OpenCode's free models have reached their usage limit. Pick a model from another provider." : `${String(p.status.message ?? "The provider is busy").slice(0, 250).replace(/\.$/, "")}.`) + when });
      }
      else if (type === "session.idle") end({ done: true });
    });
    call("POST", `/session/${id}/prompt_async`, { agent: "study", system, model: { providerID: body.provider, modelID: body.model }, ...(body.effort ? { variant: "low" } : {}), parts })
      .then((r) => { if (!r.ok) end({ error: "OpenCode refused the request. Pick another model." }); }, () => end({ error: "Could not reach OpenCode." }));
  });
  listeners.delete(id);
  res.end();
  await call("DELETE", `/session/${id}`).catch(() => {}); // keep the user's OpenCode history clean
}

export async function models(): Promise<Model[]> {
  await start();
  const d = await (await call("GET", "/config/providers")).json() as any;
  // Without its own login, "opencode" offers only free models with a small shared limit.
  for (const p of d.providers) if (p.id === "opencode" && Object.values<any>(p.models).every((m) => !m.cost?.input && !m.cost?.output)) { p.name = "OpenCode free models, limited use"; p.limited = true; }
  return d.providers.flatMap((p: any) => Object.values(p.models).filter((m: any) => m.status !== "deprecated" && m.capabilities?.output?.text).map((m: any): Model => ({
    id: m.id, provider: p.id, providerName: p.name, name: m.name, images: !!m.capabilities?.input?.image, context: m.limit?.context ?? 128000,
    price: [m.cost?.input ?? 0, m.cost?.output ?? 0], effort: "low" in (m.variants ?? {}), ...(p.limited ? { limited: true } : {}),
  }))).sort((a: Model, b: Model) => +!!a.limited - +!!b.limited);
}

for (const s of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.once(s, () => { stop(); process.exit(0); });
process.once("exit", stop);
