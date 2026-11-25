import nacl from "tweetnacl";
import { verifyLicense, formatDevice, type LicenseInfo } from "@/lib/license";
import { LICENSE_PUBLIC_KEY } from "./license-public-key";
import { getKv, setKv } from "./db";
import { hardwareSeed } from "./native";

/** Device code: hash of the Android ID (survives reinstall) or a stored random value. */
export async function getDeviceHex(): Promise<string> {
  const seed = hardwareSeed();
  if (seed) {
    const h = nacl.hash(new TextEncoder().encode(`rxpad:${seed}`));
    return Array.from(h.slice(0, 4))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
  }
  let saved = (await getKv<string>("device")) ?? localStorage.getItem("rx-device") ?? "";
  if (!/^[0-9A-F]{8}$/.test(saved)) {
    saved = Array.from(crypto.getRandomValues(new Uint8Array(4)))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
  }
  await setKv("device", saved);
  localStorage.setItem("rx-device", saved);
  return saved;
}

export const deviceLabel = formatDevice;

export async function checkStoredLicense(
  device: string,
): Promise<{ info: LicenseInfo | null; error?: string }> {
  const key = await getKv<string>("license");
  if (!key) return { info: null };
  const last = (await getKv<number>("last_seen")) ?? 0;
  const now = Date.now();
  if (now + 36 * 3600_000 < last)
    return {
      info: null,
      error: "The phone's date looks wrong. Set the correct date and reopen the app.",
    };
  const effectiveNow = Math.max(now, last);
  const r = verifyLicense(LICENSE_PUBLIC_KEY, device, key, effectiveNow);
  if (!r.ok) return { info: null, error: r.error };
  await setKv("last_seen", effectiveNow);
  return { info: r.info };
}

export async function activate(device: string, key: string) {
  const last = (await getKv<number>("last_seen")) ?? 0;
  const now = Date.now();
  if (now + 36 * 3600_000 < last)
    throw new Error("The phone's date looks wrong. Set the correct date and reopen the app.");
  const effectiveNow = Math.max(now, last);
  const r = verifyLicense(LICENSE_PUBLIC_KEY, device, key, effectiveNow);
  if (!r.ok) throw new Error(r.error);
  await setKv("license", key.trim());
  await setKv("last_seen", effectiveNow);
  return r.info;
}

export async function deactivate() {
  await setKv("license", null);
}
