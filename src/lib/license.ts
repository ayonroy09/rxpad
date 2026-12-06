import nacl from "tweetnacl";

/** Offline license keys: 8-byte payload + Ed25519 signature, Crockford base32. */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const EPOCH = Date.UTC(2026, 0, 1);
const DAY = 86_400_000;
export const MASTER_DEVICE = "FFFFFFFF";

export type LicensePlan = "clinic" | "admin";
export type LicenseInfo = { device: string; plan: LicensePlan; expiresOn: string | null };

export function b32encode(bytes: Uint8Array): string {
  let bits = 0,
    value = 0,
    out = "";
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function b32decode(text: string): Uint8Array | null {
  const clean = text
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");
  const out: number[] = [];
  let bits = 0,
    value = 0;
  for (const ch of clean) {
    const v = ALPHABET.indexOf(ch);
    if (v < 0) return null;
    value = (value << 5) | v;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

export function normalizeDevice(code: string): string | null {
  const hex = code
    .toUpperCase()
    .replace(/^RXBN/, "")
    .replace(/[^0-9A-F]/g, "");
  return hex.length === 8 ? hex : null;
}

export function formatDevice(hex: string) {
  return `RXBN-${hex.slice(0, 4)}-${hex.slice(4, 8)}`;
}

export function buildPayload(device: string, plan: LicensePlan, expiresOn: string | null) {
  if (!/^[0-9A-F]{8}$/i.test(device)) {
    throw new Error("Device must contain exactly 8 hexadecimal characters.");
  }
  let days = 0;
  if (expiresOn !== null) {
    const parsed = Date.parse(expiresOn);
    if (Number.isNaN(parsed)) throw new Error("Choose a valid expiry date.");
    const rawDays = Math.round((parsed - EPOCH) / DAY);
    if (rawDays < 1 || rawDays > 65535) {
      throw new RangeError("Expiry date must be between 1 and 65535 days after 2026-01-01.");
    }
    days = rawDays;
  }
  const p = new Uint8Array(8);
  for (let i = 0; i < 4; i++) p[i] = parseInt(device.slice(i * 2, i * 2 + 2), 16);
  p[4] = plan === "admin" ? 1 : 0;
  p[5] = (days >> 8) & 255;
  p[6] = days & 255;
  p[7] = 1;
  return p;
}

export function groupKey(raw: string) {
  return raw.match(/.{1,6}/g)?.join("-") ?? raw;
}

export function signLicense(
  secretKey: Uint8Array,
  device: string,
  plan: LicensePlan,
  expiresOn: string | null,
) {
  const payload = buildPayload(device, plan, expiresOn);
  const sig = nacl.sign.detached(payload, secretKey);
  const all = new Uint8Array(72);
  all.set(payload);
  all.set(sig, 8);
  return groupKey(b32encode(all));
}

/** Verify a key against this device. Returns license info or an error message. */ export function verifyLicense(
  publicKeyB32: string,
  deviceHex: string,
  key: string,
  now = Date.now(),
): { ok: true; info: LicenseInfo } | { ok: false; error: string } {
  const pk = b32decode(publicKeyB32);
  const bytes = b32decode(key);
  if (!pk || pk.length !== 32)
    return { ok: false, error: "App is missing its license public key." };
  if (!bytes || bytes.length < 72)
    return { ok: false, error: "This key is incomplete. Copy the whole key." };
  const payload = bytes.slice(0, 8),
    sig = bytes.slice(8, 72);
  if (!nacl.sign.detached.verify(payload, sig, pk))
    return { ok: false, error: "This key is not valid." };
  const device = Array.from(payload.slice(0, 4))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
  if (device !== MASTER_DEVICE && device !== deviceHex)
    return { ok: false, error: "This key belongs to a different device." };
  const days = (payload[5]! << 8) | payload[6]!;
  const expiresOn = days ? new Date(EPOCH + days * DAY).toISOString().slice(0, 10) : null;
  if (expiresOn && now > Date.parse(expiresOn) + DAY)
    return { ok: false, error: `This license expired on ${expiresOn}.` };
  return { ok: true, info: { device, plan: payload[4] === 1 ? "admin" : "clinic", expiresOn } };
}

/** How the server labels a master key in the `licenses` table. */
export const MASTER_LABEL = "MASTER (any device)";

/** A row of `public.licenses`, as much of it as choosing a key needs. */
export type LicenseRow = {
  device_code?: string | null;
  license_key?: string | null;
  plan?: string | null;
  expires_on?: string | null;
  revoked_at?: string | null;
  issued_at?: string | null;
};

/** True while a row licenses a phone: nothing revoked it and its expiry has not passed. */
export function licenseRowActive(row: LicenseRow, today = new Date().toISOString().slice(0, 10)) {
  if (row.revoked_at) return false;
  if (row.expires_on && row.expires_on < today) return false;
  return true;
}

/**
 * The key a phone should activate with, out of the rows the server returned.
 * An active master key wins (the owner's phone is licensed everywhere), then an
 * active key for this device, newest first. Revoked and expired rows never win:
 * reusing one is exactly how a freshly issued master key stayed unusable.
 */
export function pickLicenseRow<T extends LicenseRow>(
  rows: T[],
  deviceHex: string,
  today?: string,
): T | undefined {
  const own = new Set([formatDevice(deviceHex), deviceHex.toUpperCase(), deviceHex]);
  const rank = (row: T) =>
    own.has(row.device_code ?? "") ? 0 : row.device_code === MASTER_LABEL ? 1 : 2;
  return rows
    .filter((row) => Boolean(row.license_key) && licenseRowActive(row, today))
    .sort((a, b) => rank(a) - rank(b) || (b.issued_at ?? "").localeCompare(a.issued_at ?? ""))[0];
}

/**
 * Who may license what. Any signed-in doctor can license a device on the clinic
 * plan; an admin account automatically gets the admin plan unless it explicitly
 * issues a clinic key for someone else. Returns null when forbidden.
 */
export function resolveLicensePlan(
  requested: string | undefined,
  isAdmin: boolean,
): LicensePlan | null {
  if (requested === "admin" && !isAdmin) return null;
  if (isAdmin && requested !== "clinic") return "admin";
  return "clinic";
}
