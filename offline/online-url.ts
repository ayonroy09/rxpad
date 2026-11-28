/**
 * The owner site's address, in the two shapes the app needs.
 *
 * `VITE_ONLINE_URL` is often written as the sign-in page (`…/auth`) because the
 * in-app viewer opens that page, while the API (`/api/config`, `/api/license`)
 * lives on the site root. Keeping `/auth` in the base sent those calls to
 * `/auth/api/…`, which answers 404: the settings refresh and the automatic
 * licence issue both failed, so a device with no key on the server never got one.
 */
export function onlineBaseUrl(raw: string | undefined): string {
  return String(raw ?? "")
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/auth$/i, "");
}

/** The sign-in page the in-app viewer opens. */
export function onlineSignInUrl(base: string): string {
  return base ? `${base}/auth` : "";
}
