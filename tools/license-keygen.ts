/**
 * License keygen for Rx Pad (RxBN) — make a key for one device ID.
 *
 *   bun tools/license-keygen.ts <device-id> [YYYY-MM-DD|never] [clinic|admin]
 *
 *   bun tools/license-keygen.ts RXBN-3F2A-11BC
 *   bun tools/license-keygen.ts RXBN-3F2A-11BC 2027-12-31
 *   bun tools/license-keygen.ts 3F2A11BC never admin
 *
 * The device ID is shown in the app's gate ("This device's ID"); the hyphen
 * parts and an RXBN prefix are optional. Requires LICENSE_SIGNING_SEED in the
 * environment (same seed as tools/keygen.ts / tools/sign-datapack.ts).
 */
import nacl from "tweetnacl";
import { signLicense, normalizeDevice, formatDevice, type LicensePlan } from "../src/lib/license";
import { LICENSE_PUBLIC_KEY } from "../offline/license-public-key";

function keypairFromSeed(seed: string) {
  const hash = nacl.hash(new TextEncoder().encode(seed));
  return nacl.sign.keyPair.fromSeed(hash.slice(0, 32));
}

const seed = process.env["LICENSE_SIGNING_SEED"];
if (!seed) {
  console.error("Set LICENSE_SIGNING_SEED in the environment first.");
  process.exit(1);
}

const [deviceArg, expiryArg = "never", planArg = "clinic"] = process.argv.slice(2);
if (!deviceArg) {
  console.error("Usage: bun tools/license-keygen.ts <device-id> [YYYY-MM-DD|never] [clinic|admin]");
  process.exit(1);
}
const device = normalizeDevice(deviceArg);
if (!device) {
  console.error("Device ID must be 8 hex characters, e.g. RXBN-3F2A-11BC or 3F2A11BC.");
  process.exit(1);
}
const plan: LicensePlan = planArg === "admin" ? "admin" : "clinic";
const expiresOn =
  expiryArg === "never" || expiryArg === "-"
    ? null
    : new Date(expiryArg).toISOString().slice(0, 10);
if (expiresOn && Number.isNaN(Date.parse(expiryArg))) {
  console.error("Expiry must be YYYY-MM-DD or 'never'.");
  process.exit(1);
}

const kp = keypairFromSeed(seed);
const key = signLicense(kp.secretKey, device, plan, expiresOn);
const roundTrip = signLicense(kp.secretKey, device, plan, expiresOn);
if (key !== roundTrip) {
  console.error("Internal error: key generation is not deterministic.");
  process.exit(1);
}

console.log(`Device:   ${formatDevice(device)} (${device})`);
console.log(`Plan:     ${plan}`);
console.log(`Expires:  ${expiresOn ?? "never"}`);
console.log(`Key:      ${key}`);
console.log(`(verify with public key ${LICENSE_PUBLIC_KEY})`);
