/**
 * Where the Supabase client keeps its session.
 *
 * Browser: this origin's localStorage, so a reload keeps the user signed in.
 * Server render: no storage at all, so nothing is persisted without a browser.
 */
export function authStorage(): Storage | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
