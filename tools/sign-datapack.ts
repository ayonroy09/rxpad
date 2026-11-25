/**
 * Data-pack signer for Rx Pad (RxBN).
 *
 *   LICENSE_SIGNING_SEED=... bun tools/sign-datapack.ts pack.json > pack.signed.json
 *
 * Seed derivation matches tools/keygen.ts (SHA-512, first 32 bytes). The seed
 * never ships in the app; devices verify packs against the embedded public key.
 */
import { readFileSync } from "node:fs";
import nacl from "tweetnacl";
import { signDataPack, type DataPack } from "../src/lib/datapack";

const seedText = process.env.LICENSE_SIGNING_SEED;
if (!seedText) {
  console.error("Set LICENSE_SIGNING_SEED in the environment first.");
  process.exit(1);
}
const file = process.argv[2];
if (!file) {
  console.error("Usage: bun tools/sign-datapack.ts <pack.json>");
  process.exit(1);
}

let pack: DataPack;
try {
  pack = JSON.parse(readFileSync(file, "utf8")) as DataPack;
} catch (err) {
  console.error(`Cannot read pack: ${err instanceof Error ? err.message : err}`);
  process.exit(1);
}
if (!["medicines", "directory"].includes(pack.kind) || !Array.isArray(pack.rows)) {
  console.error('Pack needs kind: "medicines" | "directory" and a rows array.');
  process.exit(1);
}

const seed = nacl.hash(new TextEncoder().encode(seedText)).slice(0, 32);
const kp = nacl.sign.keyPair.fromSeed(seed);
process.stdout.write(JSON.stringify(signDataPack(pack, kp.secretKey), null, 2));
