import { test, expect } from "bun:test";
import nacl from "tweetnacl";
import { signLicense, verifyLicense, b32encode } from "../license";

const kp = nacl.sign.keyPair.fromSeed(new Uint8Array(32).fill(7));
const pub = b32encode(kp.publicKey);

test("rejects a device code that is not 8 hex characters", () => {
  expect(() => signLicense(kp.secretKey, "XYZ", "clinic", null)).toThrow();
});

test("rejects an invalid expiry date instead of making a lifetime key", () => {
  expect(() => signLicense(kp.secretKey, "1A2B3C4D", "clinic", "not-a-date")).toThrow();
});

test("rejects expiry dates past the 65535-day range", () => {
  expect(() => signLicense(kp.secretKey, "1A2B3C4D", "clinic", "2300-01-01")).toThrow(RangeError);
});

test("lifetime key verifies on its device and fails on another", () => {
  const key = signLicense(kp.secretKey, "1A2B3C4D", "clinic", null);
  expect(verifyLicense(pub, "1A2B3C4D", key).ok).toBe(true);
  expect(verifyLicense(pub, "DEADBEEF", key).ok).toBe(false);
});
