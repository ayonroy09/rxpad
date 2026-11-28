// Standalone offline build for the Android app (no server, no database).
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import fs from "node:fs";
import { writeSpaFallbackRoutes } from "./tools/offline-spa-fallback";

// offline/index.html in this workspace is a stale build artifact (it points at
// a pre-built bundle instead of the source), so the real entry main.tsx is fed
// to rollup directly and the dist HTML is written after the build.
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
      // emptyOutDir wiped any previous route stubs — regenerate them so the
      // preview host and static servers answer 200 on linked paths like /auth.
      writeSpaFallbackRoutes(out);
      // emptyOutDir also wiped the admin-panel preview harness — restore it
      // from its prebuilt output so /admin-preview-tmp/ keeps answering 200.
      const harnessDist = path.resolve(import.meta.dirname, "tools/admin-preview-harness/dist");
      if (fs.existsSync(harnessDist)) {
        fs.cpSync(harnessDist, path.join(out, "admin-preview-tmp"), { recursive: true });
      }
    },
  };
}

// The app must know where its own website is. Without this value, owner
// sign-in, profile sync (logo, watermark, doctor details) and the in-app admin
// panel all refuse with "not configured", and the app looks empty. The public
// site address is the default; VITE_ONLINE_URL overrides it for a staging build.
const SITE_URL = process.env.VITE_ONLINE_URL || "https://ayonroy09-rxpad.royayon01.workers.dev";
// Both values are public (they ship to every browser on the website). The app
// needs them baked in: without the key it cannot sign in until its first
// /api/config fetch succeeds, which is why a phone that launched with no network
// answered "Online sign-in is not configured in this build" and stayed that way.
const SUPABASE_URL =
  process.env.VITE_SUPABASE_URL || "https://thqwipkpcblhwhaimxcd.supabase.co";
const SUPABASE_KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || "";
if (!SUPABASE_KEY) {
  console.warn(
    "offline build: VITE_SUPABASE_PUBLISHABLE_KEY missing — sign-in works only after " +
      "the app reaches the website once (it fetches the key from /api/config).",
  );
}

export default defineConfig({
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
});
