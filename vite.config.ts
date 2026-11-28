// Explicit TanStack Start config: TanStack Start + nitro (cloudflare-module
// preset, .output/server + .output/public). No wrapper package supplies the
// plugin chain, so the build has no third-party config dependency.
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { nitro } from "nitro/vite";

// Supabase connection details come from the environment (.env, see .env.example).
// Only the publishable (anon) key belongs here — it is public by design and
// protected by row-level security. Never put the service-role key in this file.
const supabaseEnv = {
  "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(process.env.VITE_SUPABASE_URL ?? ""),
  "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "",
  ),
  "import.meta.env.VITE_SUPABASE_PROJECT_ID": JSON.stringify(
    process.env.VITE_SUPABASE_PROJECT_ID ?? "",
  ),
  // Where the clinic artwork in public/branding is served from (same default as
  // the offline build) so a prescription can pull it over the network.
  "import.meta.env.VITE_ONLINE_URL": JSON.stringify(
    process.env.VITE_ONLINE_URL ?? "https://ayonroy09-rxpad.royayon01.workers.dev",
  ),
};

export default defineConfig({
  define: supabaseEnv,
  // Served through the workspace preview host: accept it and any proxied Host.
  server: { host: true, allowedHosts: true },
  preview: { host: true, allowedHosts: true },
  plugins: [
    // TanStack's router/code-splitter plugin must run before the JSX transform.
    tanstackStart({
      importProtection: {
        behavior: "error",
        client: {
          files: ["**/server/**"],
          specifiers: ["server-only"],
        },
      },
      // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
      // nitro/vite builds from this
      server: { entry: "server" },
    }),
    react(),
    tailwindcss(),
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    nitro({ defaultPreset: "cloudflare-module" }),
  ],
});
