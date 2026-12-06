import clinicLogo from "@/assets/branding/clinic-logo.png";
import clinicWatermark from "@/assets/branding/clinic-watermark.png";

/**
 * Public address of the website that serves `public/branding/*`. The offline
 * build defines the same value so a phone that does have network pulls the
 * clinic artwork from the server instead of only from its own bundle.
 */
const ONLINE_URL = String(import.meta.env.VITE_ONLINE_URL ?? "").replace(/\/+$/, "");

/** Clinic artwork as served by the website. */
export const SERVER_CLINIC_LOGO = `${ONLINE_URL}/branding/clinic-logo.png`;
export const SERVER_CLINIC_WATERMARK = `${ONLINE_URL}/branding/clinic-watermark.png`;

/**
 * Clinic artwork shipped with every build (website, Android APK, Windows app).
 * Used when the server copy cannot be reached: a device with no network, or a
 * profile that has no artwork of its own.
 */
export const DEFAULT_CLINIC_LOGO = clinicLogo;
export const DEFAULT_CLINIC_WATERMARK = clinicWatermark;

function currentSupabaseHost(): string {
  try {
    return new URL(String(import.meta.env.VITE_SUPABASE_URL ?? "")).host;
  } catch {
    return "";
  }
}

/**
 * Whether a stored `logo_url` / `watermark_url` can still load today.
 *
 * Two shapes in old profile rows are dead and must not be rendered:
 * signed URLs (`/object/sign/…?token=…`) from the retired project — they expire;
 * and public paths that lost the per-user folder, e.g.
 * `/storage/v1/object/public/profile-assets/clinic-logo.png`, while the bucket
 * only holds `profile-assets/<user id>/<file>`.
 */
function usableArtwork(url: string): boolean {
  // Offline Android/Windows profile images are stored as compact base64 image data URLs.
  if (/^data:image\/(?:png|jpeg|jpg|webp|svg\+xml|gif);base64,/i.test(url)) return true;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
  if (parsed.pathname.includes("/object/sign/")) return false;
  // Anything that is not Supabase storage (our own site, a clinic CDN) is left alone.
  if (!parsed.host.endsWith(".supabase.co")) return true;
  const host = currentSupabaseHost();
  if (!host || parsed.host !== host) return false;
  return /\/storage\/v1\/object\/public\/profile-assets\/[^/]+\/[^/]+$/.test(parsed.pathname);
}

/**
 * The URL a prescription should use for the clinic artwork: the doctor's own
 * uploaded image when it is still valid, otherwise the copy on the website.
 */
export function clinicArtwork(
  stored: string | null | undefined,
  kind: "logo" | "watermark",
): string {
  const server = kind === "logo" ? SERVER_CLINIC_LOGO : SERVER_CLINIC_WATERMARK;
  const value = (stored ?? "").trim();
  return value && usableArtwork(value) ? value : server;
}

/**
 * The URL an image element should use: the server-hosted one until it fails to
 * load, then the bundled copy — a missing, stale or unreachable URL must never
 * leave a broken-image icon on a prescription.
 */
export function brandSrc(
  remote: string | null | undefined,
  failed: boolean,
  fallback: string,
): string {
  return !remote || failed ? fallback : remote;
}
