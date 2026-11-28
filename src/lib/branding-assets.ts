import clinicLogo from "@/assets/branding/clinic-logo.png";
import clinicWatermark from "@/assets/branding/clinic-watermark.png";

/**
 * Clinic artwork shipped with every build (website, Android APK, Windows app).
 * `doctor_profiles.logo_url` / `watermark_url` are the source of truth when they
 * load; these are the fallback for a device with no network, for a profile that
 * has no artwork yet, or for a stored URL that has gone stale.
 */
export const DEFAULT_CLINIC_LOGO = clinicLogo;
export const DEFAULT_CLINIC_WATERMARK = clinicWatermark;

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
