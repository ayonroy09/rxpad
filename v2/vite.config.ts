import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  root: __dirname,
  plugins: [react()],
  server: {
    host: true,
    allowedHosts: true,
    fs: { allow: [".."] },
  },
  build: { outDir: "dist" },
});
