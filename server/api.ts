import { type ChildProcess, execFile } from "node:child_process";
import { createReadStream, createWriteStream, existsSync, renameSync, rmSync, statSync } from "node:fs";
import { mkdtemp, readdir } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { pathToFileURL } from "node:url";
import { chat, find, models, stop } from "./opencode.ts";
import { DATA, STORES, fileOf, get, list, put, remove } from "./store.ts";

const MAX_FILE = 300_000_000, MAX_JSON = 50_000_000;
const OFFICE = /^\.(pptx?|ppsx?|odp|docx?|odt)$/;
class Bad extends Error { code: number; constructor(code: number, m: string) { super(m); this.code = code; } }
const json = (res: ServerResponse, body: string, code = 200) => { res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end(body); };
const office = () => find("soffice") ?? find("libreoffice") ?? ["/Applications/LibreOffice.app/Contents/MacOS/soffice"].find(existsSync);

async function read(req: IncomingMessage) {
  const parts: Buffer[] = []; let n = 0;
  for await (const b of req) { if ((n += b.length) > MAX_JSON) throw new Bad(413, "That is too large."); parts.push(b); }
  return Buffer.concat(parts).toString();
}
/** Streams an upload to disk. A half-finished upload never replaces a good file. */
async function toDisk(req: IncomingMessage, path: string) {
  let n = 0; const limit = new Transform({ transform(b, _, cb) { cb((n += b.length) > MAX_FILE ? new Bad(413, "That file is larger than 300 MB.") : null, b); } });
  try { await pipeline(req, limit, createWriteStream(path + ".part")); renameSync(path + ".part", path); } catch (e) { rmSync(path + ".part", { force: true }); throw e; }
}
let queue: Promise<unknown> = Promise.resolve();
async function convert(req: IncomingMessage, res: ServerResponse, ext: string) {
  const bin = office();
  if (!OFFICE.test(ext)) throw new Bad(400, "That file type is not supported.");
  if (!bin) throw new Bad(501, "Install LibreOffice to add PowerPoint files, or export them to PDF.");
  const dir = await mkdtemp(join(tmpdir(), "openstudy-"));
  try {
    await toDisk(req, join(dir, "in" + ext));
    // Its own profile, so it works while LibreOffice is open. One at a time.
    const run = queue.then(() => new Promise<void>((ok, no) => { const c: ChildProcess = execFile(bin, [`-env:UserInstallation=${pathToFileURL(join(dir, "profile"))}`, "--headless", "--convert-to", "pdf", "--outdir", dir, join(dir, "in" + ext)], { timeout: 180_000 }, (e) => (e ? no(e) : ok())); c.stdin?.end(); }));
    queue = run.catch(() => {}); await run.catch(() => {});
    if (!(await readdir(dir)).includes("in.pdf")) throw new Bad(422, "LibreOffice could not convert that file.");
    res.writeHead(200, { "Content-Type": "application/pdf", "Content-Length": statSync(join(dir, "in.pdf")).size });
    await pipeline(createReadStream(join(dir, "in.pdf")), res);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

/** Answers /api requests. Returns false for anything else. */
export async function handle(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  const url = new URL(req.url ?? "/", "http://x");
  if (!url.pathname.startsWith("/api/")) return false;
  const [, , what, a, b] = url.pathname.split("/").map(decodeURIComponent), m = req.method, host = req.headers.host ?? "", origin = req.headers.origin;
  try {
    // Other websites and other computers must not reach your files or use your AI account.
    if (!/^(localhost|127\.0\.0\.1):\d+$/.test(host) || (origin && origin !== `http://${host}`) || (m !== "GET" && !origin)) throw new Bad(403, "Not allowed.");
    const id = what === "files" ? a : b;
    if (id !== undefined && !/^[\w:-]{1,80}$/.test(id)) throw new Bad(400, "Bad request.");
    if (what === "data" && STORES.includes(a)) {
      if (m === "GET" && !b) json(res, list(a, url.searchParams.get("of") ?? undefined));
      else if (m === "GET") json(res, get(a, b) ?? "null");
      else if (m === "PUT" && b) { put(a, b, await read(req)); json(res, "true"); }
      else if (m === "DELETE" && b) { remove(a, b); json(res, "true"); }
      else throw new Bad(405, "Bad request.");
    } else if (what === "files" && a && !a.includes(":")) {
      if (m === "PUT") { await toDisk(req, fileOf(a)); json(res, "true"); }
      else if (!existsSync(fileOf(a))) throw new Bad(404, "This file is missing.");
      else { res.writeHead(200, { "Content-Type": "application/pdf", "Content-Length": statSync(fileOf(a)).size, "Cache-Control": "no-store" }); await pipeline(createReadStream(fileOf(a)), res); }
    } else if (what === "convert" && m === "POST") await convert(req, res, (url.searchParams.get("ext") ?? "").toLowerCase());
    else if (what === "status") json(res, JSON.stringify({ opencode: !!find("opencode"), office: !!office(), data: DATA }));
    else if (what === "models") { if (url.searchParams.has("again")) stop(); json(res, JSON.stringify(await models())); }
    else if (what === "chat" && m === "POST") await chat(await read(req), res);
    else throw new Bad(404, "Not found.");
  } catch (e) {
    if (!(e instanceof Bad)) console.error(e);
    if (!res.headersSent) json(res, JSON.stringify({ error: (e as Error).message }), e instanceof Bad ? e.code : 500); else res.destroy();
  }
  return true;
}
