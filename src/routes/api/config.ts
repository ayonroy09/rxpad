import { createFileRoute } from "@tanstack/react-router";
import { supabaseServerEnv } from "@/lib/server-env";

/**
 * GET /api/config -> { url, key }
 *
 * The public Supabase settings (project URL and publishable key). Both are
 * public by design — row-level security protects the data — and the app needs
 * them to sign in. Serving them at runtime means a key rotation only has to
 * update the Worker's environment (SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY):
 * installed apps and open browser tabs pick the new key up without a rebuild.
 */
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Max-Age": "86400",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...CORS },
  });
}

export const Route = createFileRoute("/api/config")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      GET: async () => {
        const { url, key, missing } = supabaseServerEnv();
        if (missing.length) return json({ error: `Missing ${missing.join(", ")}` }, 500);
        return json({ url, key });
      },
    },
  },
});
