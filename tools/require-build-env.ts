import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

// Build guard: a Worker or site built without the Supabase settings starts up
// throwing — the app renders an error page and Data Centre silently shows
// zeros. Both values are public (they ship in every client bundle anyway), but
// the app deliberately reads them from the environment, so every production
// build must have them set. See docs/DEPLOY-CLOUDFLARE.md.
const dotEnv: Record<string, string> = {};
const envPath = resolve(process.cwd(), ".env");
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed
      .slice(eq + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
    if (val) dotEnv[key] = val;
  }
}

const required = [
  ["VITE_SUPABASE_URL", "SUPABASE_URL"],
  ["VITE_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_PUBLISHABLE_KEY"],
] as const;

const missing = required
  .filter((names) => names.every((name) => !process.env[name] && !dotEnv[name]))
  .map((names) => names[0]);

if (missing.length > 0) {
  console.error(
    `\nBuild blocked: missing Supabase environment variable(s): ${missing.join(", ")}.\n` +
      `A build without them produces a deployment that crashes on startup\n` +
      `(error page on every route, Data Centre stuck at 0 Medicines / 0 Doctors / 0 Clinics).\n` +
      `Export them (or set them in .env) before building, e.g.:\n` +
      `  VITE_SUPABASE_URL=https://<project>.supabase.co \\\n` +
      `  VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_... npm run build\n` +
      `See docs/DEPLOY-CLOUDFLARE.md for the full variable list.\n`,
  );
  process.exit(1);
}
