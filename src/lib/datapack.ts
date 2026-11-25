import nacl from "tweetnacl";

/**
 * Signed data packs: the owner-side way to push medicine-catalog or
 * doctor-directory updates onto offline devices without a server. A pack is
 * canonical JSON signed with the same Ed25519 key that signs licenses; the app
 * verifies it against the embedded public key before touching its database.
 *
 * No scraped or personal directory data may be committed to this repository —
 * packs are built privately with tools/sign-datapack.ts and imported on-device.
 */

export type MedicinePackRow = {
  name: string;
  generic_name?: string;
  manufacturer?: string;
  dosage_form?: string;
  strength?: string;
  dose?: string;
};

export type DirectoryPackRow = {
  kind: "doctor" | "clinic" | "hospital";
  name: string;
  specialty?: string;
  degrees?: string;
  address?: string;
  phone?: string;
};

export type DataPack = {
  kind: "medicines" | "directory";
  version: number;
  created_at: string;
  rows: MedicinePackRow[] | DirectoryPackRow[];
};

export type SignedDataPack = { pack: DataPack; signature: string };

/** Deterministic JSON so signatures survive key-order differences. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`);
  return `{${entries.join(",")}}`;
}

function packBytes(pack: DataPack): Uint8Array {
  return new TextEncoder().encode(canonicalJson(pack));
}

export function signDataPack(pack: DataPack, secretKey: Uint8Array): SignedDataPack {
  return {
    pack,
    signature: b32encode(nacl.sign.detached(packBytes(pack), secretKey)),
  };
}

export function verifyDataPack(
  signed: unknown,
  publicKeyB32: string,
): { ok: true; pack: DataPack } | { ok: false; error: string } {
  const obj = signed as { pack?: unknown; signature?: unknown } | null;
  if (!obj || typeof obj !== "object" || typeof obj.signature !== "string" || !obj.pack)
    return { ok: false, error: "This file is not a signed Rx Pad data pack." };
  const pk = b32decode(publicKeyB32);
  const sig = b32decode(obj.signature);
  if (!pk || pk.length !== 32 || !sig)
    return { ok: false, error: "The pack signature is unreadable." };
  const pack = obj.pack as DataPack;
  if (!pack || !["medicines", "directory"].includes(pack.kind) || !Array.isArray(pack.rows))
    return { ok: false, error: "This pack has an unknown kind or is missing its rows." };
  if (!nacl.sign.detached.verify(packBytes(pack), sig, pk))
    return { ok: false, error: "This pack is not signed by the app publisher." };
  return { ok: true, pack };
}

// Crockford base32, same alphabet as the license keys.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

function b32encode(bytes: Uint8Array): string {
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

function b32decode(text: string): Uint8Array | null {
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
