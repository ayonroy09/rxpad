/**
 * Minimal storage pass-through for Supabase auth.
 *
 * This app no longer runs inside a hosted editor that brokers the session, so
 * there is nothing to post anywhere: the session stays in this origin's
 * localStorage. Scheduled for deletion together with this file's old name.
 */
export function brokeredPreviewStorage() {
  if (typeof window === "undefined") return undefined;
  return window.localStorage;
}
