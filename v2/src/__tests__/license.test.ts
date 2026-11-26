import { describe, test, expect } from "bun:test";
import nacl from "tweetnacl";
import {
  b32encode,
  buildPayload,
  signLicense,
  verifyLicense,
  normalizeDevice,
  formatDevice,
  MASTER_DEVICE,
} from "../license";

function keypair() {
  const hash = nacl.hash(new TextEncoder().encode("test-seed-for-v2-license-roundtrip"));
  return nacl.sign.keyPair.fromSeed(hash.slice(0, 32));
}

const TEST_PUBLIC_KEY = b32encode(keypair().publicKey);

describe("license", () => {
  test("sign → verify round trip accepts the right device", () => {
    const kp = keypair();
    const key = signLicense(kp.secretKey, "3F2A11BC", "clinic", null);
    const result = verifyLicense(TEST_PUBLIC_KEY, "3F2A11BC", key);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.info.device).toBe("3F2A11BC");
      expect(result.info.plan).toBe("clinic");
      expect(result.info.expiresOn).toBeNull();
    }
  });

  test("key with the master device ID activates on any device as admin", () => {
    const kp = keypair();
    const key = signLicense(kp.secretKey, MASTER_DEVICE, "admin", null);
    for (const device of ["00000000", "3F2A11BC", "FFFFFFFF"]) {
      const result = verifyLicense(TEST_PUBLIC_KEY, device, key);
      expect(result.ok).toBe(true);
      if (result.ok) expect(result.info.plan).toBe("admin");
    }
  });

  test("key for another device is rejected", () => {
    const kp = keypair();
    const key = signLicense(kp.secretKey, "3F2A11BC", "clinic", null);
    const result = verifyLicense(TEST_PUBLIC_KEY, "00000000", key);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/different device/);
  });

  test("expired key is rejected", () => {
    const kp = keypair();
    const key = signLicense(kp.secretKey, "3F2A11BC", "clinic", "2026-01-02");
    const now = Date.UTC(2026, 0, 5);
    const result = verifyLicense(TEST_PUBLIC_KEY, "3F2A11BC", key, now);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/expired/);
  });

  test("tampered or truncated key is rejected", () => {
    const kp = keypair();
    const key = signLicense(kp.secretKey, "3F2A11BC", "clinic", null);
    const truncated = key.slice(0, key.length - 6);
    expect(verifyLicense(TEST_PUBLIC_KEY, "3F2A11BC", truncated).ok).toBe(false);
    const flipped =
      key.slice(0, 4) + (key[4] === "A" ? "B" : "A") + key.slice(5);
    expect(verifyLicense(TEST_PUBLIC_KEY, "3F2A11BC", flipped).ok).toBe(false);
  });

  test("device id helpers", () => {
    expect(normalizeDevice("RxBN-3F2A-11BC")).toBe("3F2A11BC");
    expect(normalizeDevice("3f2a11bc")).toBe("3F2A11BC");
    expect(normalizeDevice("nope")).toBeNull();
    expect(formatDevice("3F2A11BC")).toBe("RXBN-3F2A-11BC");
    expect(() => buildPayload("XYZ", "clinic", null)).toThrow(/8 hexadecimal/);
  });
});
