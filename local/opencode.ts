/**
 * Development only: lets the app use the OpenCode login already on this computer,
 * so you don't need to paste a key. It runs `opencode serve` with every tool denied
 * and never reads the key itself. It is not part of the deployed Worker.
 */
import { type ChildProcess, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { createServer } from "node:net";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { parse } from "jsonc-parser";
import type { Plugin } from "vite";
import { type Chunk, type Model, checkRequest } from "../worker/api.ts";

const WORK = join(tmpdir(), `openstudy-${process.getuid?.() ?? "user"}`); // empty, so OpenCode has no project to look at
const password = randomBytes(24).toString("base64url");
let child: ChildProcess | null = null, port = 0, starting: Promise<void> | null = null;
const listeners = new Map<string, (type: string, p: any) => void>();

const exe = () => [...(process.env.PATH ?? "").split(process.platform === "win32" ? ";" : ":").map((d) => join(d, "opencode")), join(homedir(), ".opencode/bin/opencode")].find(existsSync);
const call = (method: string, path: string, body?: unknown, signal: AbortSignal | undefined = AbortSignal.timeout(20_000)) =>
  fetch(`http://127.0.0.1:${port}${path}`, {
    method, signal, body: body === undefined ? undefined : JSON.stringify(body),
    headers: { Authorization: "Basic " + Buffer.from(`opencode:${password}`).toString("base64"), "Content-Type": "application/json" },
  });

function start() {
  if (child && child.exitCode === null && starting) return starting;
  return (starting = (async () => {
    const bin = exe();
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
    child = spawn(bin, ["serve", "--pure", "--hostname", "127.0.0.1", "--port", String(port)], {
      cwd: WORK, stdio: "ignore",
      env: { ...env, XDG_CONFIG_HOME: join(WORK, "config"), OPENCODE_SERVER_PASSWORD: password, OPENCODE_DISABLE_CLAUDE_CODE: "1", OPENCODE_DISABLE_AUTOUPDATE: "1",
        OPENCODE_CONFIG_CONTENT: JSON.stringify({ share: "disabled", permission: deny, ...(provider ? { provider } : {}), agent: { study: { mode: "primary", prompt: "Follow the instructions in the message.", permission: deny } } }) },
    });
    for (let i = 0; i < 80 && child.exitCode === null; i++) {
      if (await call("GET", "/session", undefined, AbortSignal.timeout(3000)).then((r) => r.ok, () => false)) { void listen(child); return; }
      await new Promise((r) => setTimeout(r, 250));
    }
    stop();
    throw new Error("OpenCode did not start.");
  })().catch((e) => { starting = null; throw e; }));
}
function stop() { child?.kill(); child = null; starting = null; }

/** One event stream shared by all requests. */
async function listen(mine: ChildProcess) {
  while (child === mine && mine.exitCode === null) {
    try {
      const r = await call("GET", "/event", undefined, new AbortController().signal);
      let buf = "";
      for await (const s of r.body!.pipeThrough(new TextDecoderStream()) as any as AsyncIterable<string>) {
        buf += s; const ls = buf.split("\n"); buf = ls.pop()!;
        for (const l of ls) if (l.startsWith("data:")) { const e = JSON.parse(l.slice(5)); listeners.get(e.properties?.sessionID)?.(e.type, e.properties); }
      }
    } catch { await new Promise((r) => setTimeout(r, 300)); }
    for (const f of [...listeners.values()]) f("session.error", { error: { data: { message: "The connection to OpenCode dropped. Try again." } } });
  }
}

async function chat(req: IncomingMessage, res: ServerResponse) {
  let raw = "";
  for await (const b of req.setEncoding("utf8")) { raw += b; if (raw.length > 20_000_000) return json(res, 413, { error: "That message is too large." }); }
  let body; try { body = checkRequest(JSON.parse(raw)); } catch { body = null; }
  if (!body) return json(res, 400, { error: "Bad request." });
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
      else if (type === "session.idle") end({ done: true });
    });
    call("POST", `/session/${id}/prompt_async`, { agent: "study", system, model: { providerID: body.provider, modelID: body.model }, ...(body.effort ? { variant: "low" } : {}), parts })
      .then((r) => { if (!r.ok) end({ error: "OpenCode refused the request. Pick another model." }); }, () => end({ error: "Could not reach OpenCode." }));
  });
  listeners.delete(id);
  res.end();
  await call("DELETE", `/session/${id}`).catch(() => {}); // keep the user's OpenCode history clean
}

async function models(): Promise<Model[]> {
  await start();
  const d = await (await call("GET", "/config/providers")).json() as any;
  return d.providers.flatMap((p: any) => Object.values(p.models).filter((m: any) => m.status !== "deprecated" && m.capabilities?.output?.text).map((m: any): Model => ({
    id: m.id, provider: p.id, providerName: p.name, name: m.name, images: !!m.capabilities?.input?.image, context: m.limit?.context ?? 128000,
    price: [m.cost?.input ?? 0, m.cost?.output ?? 0], effort: "low" in (m.variants ?? {}),
  })));
}

const json = (res: ServerResponse, code: number, o: unknown) => { res.writeHead(code, { "Content-Type": "application/json" }).end(JSON.stringify(o)); };

export function localOpenCode(): Plugin {
  return {
    name: "openstudy-local-opencode", apply: "serve",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith("/local/")) return next();
        const host = req.headers.host ?? "", origin = req.headers.origin;
        // Other websites must not be able to spend the user's quota.
        if (!/^(localhost|127\.0\.0\.1):\d+$/.test(host) || (req.method === "POST" && origin !== `http://${host}`)) return json(res, 403, { error: "Not allowed." });
        try {
          if (req.url === "/local/models") return json(res, 200, await models());
          if (req.url === "/local/chat" && req.method === "POST") return await chat(req, res);
          json(res, 404, { error: "Not found." });
        } catch (e) { if (!res.headersSent) json(res, 502, { error: (e as Error).message }); else res.end(); }
      });
      server.httpServer?.once("close", stop);
      process.once("exit", stop);
    },
  };
}
