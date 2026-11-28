/**
 * Error-boundary reporting.
 *
 * Ships as a console log: the app has no hosted error collector and must work
 * with no network. Scheduled for deletion with the module it replaced.
 */
export function reportError(error: unknown, context: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;
  console.error("[error-boundary]", error, {
    route: window.location.pathname,
    ...context,
  });
}
