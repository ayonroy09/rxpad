import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Master-login backend: the same Supabase project the website uses, so the
 * master username/password works in both places. Values come from the build
 * environment (see .env.example); without them the login option reports that
 * the connected mode is not configured instead of crashing offline use.
 */
const SUPABASE_URL = import.meta.env["VITE_SUPABASE_URL"] as string | undefined;
const SUPABASE_KEY = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined;

export const masterLoginConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);

export const supabase: SupabaseClient | null = masterLoginConfigured
  ? createClient(SUPABASE_URL!, SUPABASE_KEY!, {
      auth: { persistSession: true, storageKey: "rx2.master-session" },
    })
  : null;

/**
 * Address of the account server (the website), used to license this device
 * right after sign-in. Configured with VITE_ONLINE_URL — the same value the
 * sign-in button opens — so the app never needs a second address.
 */
export const onlineOrigin = (import.meta.env["VITE_ONLINE_URL"] as string | undefined) ?? "";

/** The website's convention: a bare username becomes <name>@rx.local. */
export function toEmail(username: string) {
  const u = username.trim().toLowerCase();
  if (!u) return "";
  return u.includes("@") ? u : `${u}@rx.local`;
}
