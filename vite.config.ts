import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { localOpenCode } from "./local/opencode.ts";

export default defineConfig({
  plugins: [localOpenCode(), react(), tailwindcss(), ...(process.env.VITEST ? [] : [cloudflare()])],
  server: { port: 5199, strictPort: true, host: "localhost" },
});
