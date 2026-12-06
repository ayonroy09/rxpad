import { createMiddleware } from "@tanstack/react-start";
import { supabase } from "./client";

let refreshInFlight: Promise<string | undefined> | null = null;

async function freshAccessToken(): Promise<string | undefined> {
  const { data } = await supabase.auth.getSession();
  const session = data.session;
  if (!session) return undefined;
  const expiresAt = session.expires_at ?? 0;
  if (expiresAt > Math.floor(Date.now() / 1000) + 60) {
    return session.access_token;
  }
  if (!refreshInFlight) {
    refreshInFlight = supabase.auth
      .refreshSession()
      .then((res) => res.data.session?.access_token ?? session.access_token)
      .catch(() => session.access_token)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

// Registered as a global `functionMiddleware` in `src/start.ts` so the browser
// always attaches a fresh bearer token to serverFn RPCs.
export const attachSupabaseAuth = createMiddleware({ type: "function" }).client(
  async ({ next }) => {
    const token = await freshAccessToken();
    return next({
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  },
);
