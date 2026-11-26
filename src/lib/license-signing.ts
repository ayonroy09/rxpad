/**
 * Ed25519 key pair used to sign offline licenses. The seed lives only in the
 * server environment (Worker secret LICENSE_SIGNING_SEED); the app embeds the
 * matching public key in offline/license-public-key.ts.
 */
export async function licenseKeyPair() {
  const seedText = process.env["LICENSE_SIGNING_SEED"];
  if (!seedText) throw new Error("License signing is not configured.");
  const nacl = (await import("tweetnacl")).default;
  const seed = nacl.hash(new TextEncoder().encode(seedText)).slice(0, 32);
  return nacl.sign.keyPair.fromSeed(seed);
}
