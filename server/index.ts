import { spawn } from "node:child_process";
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { extname, join, normalize, resolve, sep } from "node:path";
import { handle } from "./api.ts";
import { models } from "./opencode.ts";

const flag = process.argv.indexOf("--port"), PORT = Number(flag > 0 ? process.argv[flag + 1] : process.env.PORT ?? 5199), ROOT = resolve(import.meta.dirname, "../dist"), URL_ = `http://localhost:${PORT}`;
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) { console.error("The port must be a number, for example --port 5300"); process.exit(1); }
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".woff2": "font/woff2" };
const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data: blob:; connect-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";

const serve = async (req: IncomingMessage, res: ServerResponse) => {
  if (await handle(req, res)) return;
  let path = "/";
  try { path = normalize(decodeURIComponent((req.url ?? "/").split("?")[0])); } catch { /* bad escape: show the app */ }
  let file = join(ROOT, path);
  if (!file.startsWith(ROOT + sep) || !existsSync(file) || !statSync(file).isFile()) {
    if (extname(path)) { res.writeHead(404).end("Not found"); return; }
    file = join(ROOT, "index.html");
  }
  res.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream", "Content-Length": statSync(file).size, "Cache-Control": /^[\\/]assets[\\/]/.test(path) ? "public, max-age=31536000, immutable" : "no-cache", "Content-Security-Policy": CSP, "X-Content-Type-Options": "nosniff" });
  createReadStream(file).pipe(res);
};
const open = () => { if (process.env.NO_OPEN) return; const [c, ...a] = process.platform === "darwin" ? ["open"] : process.platform === "win32" ? ["cmd", "/c", "start", ""] : ["xdg-open"]; spawn(c, [...a, URL_], { stdio: "ignore", detached: true }).on("error", () => {}).unref(); };
const server = createServer((req, res) => void serve(req, res));
server.on("error", (e: NodeJS.ErrnoException) => {
  if (e.code !== "EADDRINUSE") throw e;
  console.error(`Port ${PORT} is in use. If OpenStudy is already running, open ${URL_}. Otherwise pick another port: ${import.meta.filename.endsWith(".ts") ? "npm start -- --port 5300" : "npx openstudy-app --port 5300"}`); process.exit(1);
});
server.listen(PORT, "127.0.0.1", () => { console.log(`OpenStudy is running at ${URL_}  (Ctrl+C to stop)`); open(); models().catch(() => {}); /* start OpenCode now, so the first question is quick */ });
// "localhost" resolves to ::1 as well as 127.0.0.1, so answer on the IPv6 loopback too.
const ipv6 = createServer((req, res) => void serve(req, res));
ipv6.on("error", (e: NodeJS.ErrnoException) => {
  if (e.code === "EADDRINUSE" || e.code === "EADDRNOTAVAIL" || e.code === "EAFNOSUPPORT" || e.code === "EPROTONOSUPPORT") return;
  throw e;
});
ipv6.listen(PORT, "::1");
