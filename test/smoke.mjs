// Starts the built app like a person would, and checks that it serves, saves and reaches OpenCode.
// With a file as argument, it starts that instead: the app as installed from npm.
import assert from "node:assert";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PORT = "5398", U = `http://localhost:${PORT}`, H = { Origin: U };
const app = spawn(process.execPath, process.argv[2] ? [process.argv[2]] : ["--experimental-strip-types", "--disable-warning=ExperimentalWarning", "server/index.ts"], { stdio: "inherit", env: { ...process.env, PORT, NO_OPEN: "1", OPENSTUDY_DATA: mkdtempSync(join(tmpdir(), "openstudy smoke ")) } });
const end = (code) => { if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(app.pid), "/T", "/F"]); else app.kill("SIGINT"); process.exit(code); };
setTimeout(() => { console.error("Took too long"); end(1); }, 100_000).unref();
try {
  let status;
  for (let i = 0; i < 60 && !status; i++) { await new Promise((r) => setTimeout(r, 250)); status = await fetch(U + "/api/status").then((r) => r.json(), () => null); }
  console.log(status); assert(status, "the server did not start");
  const page = await (await fetch(U)).text(), js = page.match(/\/assets\/[^"]+\.js/)[0], r = await fetch(U + js);
  assert.equal(r.status, 200); assert.match(r.headers.get("cache-control"), /immutable/);
  assert.equal((await fetch(U + "/..%2f..%2fpackage.json")).status, 404);
  assert.equal((await fetch(U + "/api/files/abc", { method: "PUT", headers: H, body: "%PDF-x" })).status, 200);
  assert.equal(await (await fetch(U + "/api/files/abc")).text(), "%PDF-x");
  if (status.opencode) { const m = await (await fetch(U + "/api/models")).json(); console.log(Array.isArray(m) ? `${m.length} models` : m); assert(m.length > 0, "OpenCode listed no models"); }
  else assert(!process.env.NEED_OPENCODE, "OpenCode was not found");
  console.log("Everything works"); end(0);
} catch (e) { console.error(e); end(1); }
