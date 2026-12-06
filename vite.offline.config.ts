// Standalone offline build for desktop and Android shells (no server required).
import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import fs from "node:fs";
import { writeSpaFallbackRoutes } from "./tools/offline-spa-fallback.ts";

function offlineIndexHtml(): Plugin {
  let js = "";
  let css = "";
  return {
    name: "offline-index-html",
    generateBundle(_options, bundle) {
      for (const file of Object.values(bundle)) {
        if (file.type === "chunk" && file.isEntry) {
          js = file.fileName;
          css = [...(file.viteMetadata?.importedCss ?? [])][0] ?? "";
        }
      }
    },
    closeBundle() {
      const out = path.resolve(import.meta.dirname, "dist-offline");
      if (!js || !css) throw new Error("offline build: entry JS/CSS not found in bundle");
      fs.writeFileSync(
        path.join(out, "index.html"),
        `<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="UTF-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />\n    <title>Rx Pad</title>\n    <link rel="stylesheet" crossorigin href="./${css}" />\n  </head>\n  <body>\n    <div id="root"></div>\n    <script type="module" crossorigin src="./${js}"></script>\n  </body>\n</html>\n`,
      );
      writeSpaFallbackRoutes(out);
    },
  };
}

export default defineConfig(({ mode }) => {
  const fileEnv = loadEnv(mode, import.meta.dirname, "VITE_");
  const SITE_URL =
    process.env.VITE_ONLINE_URL ||
    fileEnv.VITE_ONLINE_URL ||
    "https://ayonroy09-rxpad.royayon01.workers.dev";
  const SUPABASE_URL =
    process.env.VITE_SUPABASE_URL ||
    fileEnv.VITE_SUPABASE_URL ||
    "https://thqwipkpcblhwhaimxcd.supabase.co";
  const SUPABASE_KEY =
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY || fileEnv.VITE_SUPABASE_PUBLISHABLE_KEY || "";

  if (!SUPABASE_KEY) {
    console.warn(
      "offline build: VITE_SUPABASE_PUBLISHABLE_KEY missing — sign-in works only after " +
        "the app reaches the website once (it fetches the key from /api/config).",
    );
  }

  return {
    root: path.resolve(import.meta.dirname, "offline"),
    base: "./",
    define: {
      "import.meta.env.VITE_ONLINE_URL": JSON.stringify(SITE_URL),
      "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(SUPABASE_URL),
      "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(SUPABASE_KEY),
    },
    plugins: [react(), tailwindcss(), offlineIndexHtml()],
    resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
    build: {
      outDir: path.resolve(import.meta.dirname, "dist-offline"),
      emptyOutDir: true,
      rollupOptions: { input: path.resolve(import.meta.dirname, "offline/main.tsx") },
    },
  };
});
