/** Finding, starting and stopping other programs on Linux, macOS and Windows. */
import { type ChildProcess, type SpawnOptions, spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";

const WIN = process.platform === "win32", ENDS = WIN ? [".exe", ".com", ".cmd", ".bat"] : [""];
export const find = (name: string, folders: string[] = []) => [...(process.env.PATH ?? "").split(delimiter), ...folders].filter(Boolean).flatMap((d) => ENDS.map((e) => join(d, name + e))).find((f) => existsSync(f));

export const opencode = () => find("opencode", [join(homedir(), ".opencode", "bin")]);
/** On Windows soffice.com waits for the work to finish, soffice.exe may not. */
export const office = () => (WIN ? [process.env.ProgramFiles, process.env["ProgramFiles(x86)"]].filter(Boolean).map((d) => join(d!, "LibreOffice", "program", "soffice.com")).find((f) => existsSync(f)) : undefined)
  ?? find("soffice", ["/Applications/LibreOffice.app/Contents/MacOS"]) ?? find("libreoffice");

/** npm installs .cmd files on Windows, and those only run through a shell. Arguments must never come from a user. */
export function start(file: string, args: string[], options: SpawnOptions): ChildProcess {
  return /\.(cmd|bat)$/i.test(file) ? spawn(`"${file}"`, args, { ...options, shell: true, windowsHide: true }) : spawn(file, args, { ...options, windowsHide: true });
}
/** Also ends programs it started itself, which Windows does not do by default. */
export function end(child: ChildProcess | null) {
  if (!child?.pid || child.exitCode !== null) return;
  if (WIN) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true }); else child.kill();
}
