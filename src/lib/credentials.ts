/** Login usernames are stored as `<name>@rx.local` emails in Supabase Auth. */
export function toEmail(username: string) {
  const u = username.trim().toLowerCase();
  if (!u) return "";
  return u.includes("@") ? u : `${u}@rx.local`;
}

export function toUsername(email: string) {
  return email.endsWith("@rx.local") ? email.slice(0, -"@rx.local".length) : email;
}

/** Letters and digits without look-alikes (no 0/O, 1/l/I), so it can be read aloud. */
const ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function generatePassword(length = 12): string {
  const limit = 256 - (256 % ALPHABET.length);
  let out = "";
  while (out.length < length) {
    const bytes = new Uint8Array(length * 2);
    crypto.getRandomValues(bytes);
    for (const b of bytes) {
      if (b < limit && out.length < length) out += ALPHABET[b % ALPHABET.length];
    }
  }
  return out;
}

export function generateUsername(name: string): string {
  const base =
    name
      .toLowerCase()
      .replace(/^(dr|prof)\.?\s+/i, "")
      .replace(/[^a-z0-9]+/g, ".")
      .replace(/^\.+|\.+$/g, "")
      .slice(0, 24) || "user";
  const suffix = new Uint8Array(1);
  crypto.getRandomValues(suffix);
  return `${base}${10 + (suffix[0] % 90)}`;
}
