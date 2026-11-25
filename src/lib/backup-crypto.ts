/**
 * Encrypted single-file backup format (.rxbak).
 *
 * "RXBAK1|<salt b64>|<iv b64>|<ciphertext b64>" — PBKDF2-SHA256 (210k rounds)
 * derives an AES-GCM-256 key from the passphrase. GCM auth covers the whole
 * payload, so a wrong passphrase or a truncated file fails closed.
 */

const MAGIC = "RXBAK1";
const PBKDF2_ROUNDS = 210_000;

const b64 = {
  encode(bytes: Uint8Array): string {
    let s = "";
    for (const b of bytes) s += String.fromCharCode(b);
    return btoa(s);
  },
  decode(text: string): Uint8Array {
    return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  },
};

async function deriveKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: salt as BufferSource, iterations: PBKDF2_ROUNDS, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export function isEncryptedBackup(text: string): boolean {
  return text.startsWith(`${MAGIC}|`);
}

export async function encryptBackup(plaintext: string, passphrase: string): Promise<string> {
  if (!passphrase) throw new Error("A passphrase is required to encrypt a backup.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);
  const ct = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: iv as BufferSource },
      key,
      new TextEncoder().encode(plaintext),
    ),
  );
  return [MAGIC, b64.encode(salt), b64.encode(iv), b64.encode(ct)].join("|");
}

export async function decryptBackup(text: string, passphrase: string): Promise<string> {
  if (!isEncryptedBackup(text)) return text;
  const [, saltB64, ivB64, ctB64] = text.trim().split("|");
  if (!saltB64 || !ivB64 || !ctB64)
    throw new Error("This backup file is damaged or incomplete.");
  if (!passphrase) throw new Error("This backup is encrypted. Enter its passphrase to restore.");
  const key = await deriveKey(passphrase, b64.decode(saltB64));
  let plain: ArrayBuffer;
  try {
    plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: b64.decode(ivB64) as BufferSource },
      key,
      b64.decode(ctB64) as BufferSource,
    );
  } catch {
    throw new Error("Wrong passphrase, or the file is not an Rx Pad backup.");
  }
  return new TextDecoder().decode(plain);
}
