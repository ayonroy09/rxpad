/**
 * License key-pair generator for Rx Pad (RxBN).
 *
 *   bun tools/keygen.ts            # generates a fresh random seed
 *   bun tools/keygen.ts my-seed    # derives the key pair from a given seed
 *
 * Derivation matches src/lib/license.functions.ts: the seed text is hashed
 * with SHA-512 (tweetnacl.hash) and the first 32 bytes become the Ed25519 seed.
 *
 * Put the printed seed in LICENSE_SIGNING_SEED (server env, admin-gated
 * functions only) and the printed public key in offline/license-public-key.ts.
 * The seed never ships in the app; only the public key does.
 */
import nacl from "tweetnacl";
import { b32encode } from "../src/lib/license";

const argSeed = process.argv[2];

if (argSeed === undefined) {
  const bytes = nacl.randomBytes(24);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  console.log("Generated a new seed. Keep it safe — anyone holding it can issue licenses.\n");
  run(hex);
} else if (argSeed.length < 16) {
  console.error("Seed too short: use at least 16 characters of random text.");
  process.exit(1);
} else {
  run(argSeed);
}

function run(seedText: string) {
  const seed = nacl.hash(new TextEncoder().encode(seedText)).slice(0, 32);
  const kp = nacl.sign.keyPair.fromSeed(seed);
  console.log("LICENSE_SIGNING_SEED (set in the server environment only):");
  console.log(`  ${seedText}`);
  console.log("\nPublic key (paste into offline/license-public-key.ts):");
  console.log(`  ${b32encode(kp.publicKey)}`);
}
