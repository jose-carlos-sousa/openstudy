import { cpSync } from "node:fs";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { localOpenCode } from "./local/opencode.ts";

// Fonts and decoders that pdf.js loads on demand.
for (const d of ["cmaps", "standard_fonts", "wasm"]) cpSync(`node_modules/pdfjs-dist/${d}`, `public/pdfjs/${d}`, { recursive: true });

export default defineConfig({
  plugins: [localOpenCode(), react(), tailwindcss(), ...(process.env.VITEST ? [] : [cloudflare()])],
  server: { port: 5199, strictPort: true, host: "localhost" },
});
