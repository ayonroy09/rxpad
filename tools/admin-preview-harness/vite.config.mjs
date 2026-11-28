import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

const here = path.resolve(import.meta.dirname);

export default defineConfig({
  root: here,
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      { find: /^\.\/admin-api$/, replacement: path.join(here, "mock-admin-api.ts") },
      { find: /^\.\/online$/, replacement: path.join(here, "mock-online.ts") },
      { find: /^@\//, replacement: path.resolve(here, "..", "src") + "/" },
    ],
  },
  server: { port: 4100, host: true, allowedHosts: true },
});
