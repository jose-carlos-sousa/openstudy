import { cpSync } from "node:fs";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Fonts and decoders that pdf.js loads on demand.
for (const d of ["cmaps", "standard_fonts", "wasm"]) cpSync(`node_modules/pdfjs-dist/${d}`, `public/pdfjs/${d}`, { recursive: true });

export default defineConfig({
  plugins: [react(), tailwindcss(), { name: "openstudy-api", apply: "serve", async configureServer(s) { const { handle } = await import("./server/api.ts"); s.middlewares.use((req, res, next) => void handle(req, res).then((done) => done || next())); } }],
  server: { port: 5200, strictPort: true, host: "localhost", watch: { ignored: ["**/data/**"] } },
  build: { chunkSizeWarningLimit: 1500, license: { fileName: "licenses.md" } },
});
