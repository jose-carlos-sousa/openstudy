#!/usr/bin/env node
// Starts the built app when it is installed from npm.
const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
  console.error(`OpenStudy needs Node 22.13 or newer, and this is ${process.versions.node}. Get it at https://nodejs.org`);
  process.exit(1);
}
const warn = process.emitWarning;
process.emitWarning = (w, ...rest) => { if (!String(w?.message ?? w).includes("SQLite")) warn.call(process, w, ...rest); };
await import("../build/server.js");
