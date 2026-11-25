// Crockford base32 alphabet (no I, L, O, U to avoid confusion)
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function generatePatientId(len = 7): string {
  let out = "";
  const buf = new Uint8Array(len);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < len; i++) buf[i] = Math.floor(Math.random() * 256);
  }
  for (let i = 0; i < len; i++) out += ALPHABET[buf[i] % ALPHABET.length];
  return out;
}

export function buildBarcodePayload(rx: { patient_id?: string | null }): string {
  // Encode only the short patient ID — scanners use it to look up the full
  // record. Long payloads create dense, unreadable bars in print.
  return (rx.patient_id ?? "").toString();
}
