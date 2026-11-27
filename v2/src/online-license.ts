import { supabase, onlineOrigin } from "./supabase";
import { formatDevice, verifyLicense, type LicenseInfo } from "./license";
import { LICENSE_PUBLIC_KEY } from "./license-public-key";

const LICENSE_PATH = "/api/license";

/**
 * Turn the website's origin (as configured for the sign-in button) into the
 * base address of the account server. A configured `https://host/auth` and a
 * bare `https://host` both yield `https://host`.
 */
export function apiOrigin(configured: string | undefined): string {
  const value = (configured ?? "").trim();
  if (!value) return "";
  try {
    return new URL(value).origin;
  } catch {
    return "";
  }
}

/**
 * Ask the account server to sign this device's license with the signed-in
 * account's token. The pad keeps the key, so the app stays unlocked offline
 * afterwards and the owner never copies a key by hand.
 */
export async function licenseDeviceForAccount(
  deviceHex: string,
): Promise<{ ok: true; info: LicenseInfo } | { ok: false; error: string }> {
  if (!supabase) return { ok: false, error: "notConfigured" };
  const origin = apiOrigin(onlineOrigin);
  if (!origin) return { ok: false, error: "noServer" };

  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) return { ok: false, error: "noSession" };

  let response: Response;
  try {
    response = await fetch(`${origin}${LICENSE_PATH}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ device: formatDevice(deviceHex), note: "Self-service app sign-in" }),
    });
  } catch {
    return { ok: false, error: "offline" };
  }

  const body = (await response.json().catch(() => ({}))) as { key?: string; error?: string };
  if (!response.ok || !body.key) {
    return { ok: false, error: body.error || `License server answered ${response.status}` };
  }

  const result = verifyLicense(LICENSE_PUBLIC_KEY, deviceHex, body.key);
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true, info: result.info };
}
