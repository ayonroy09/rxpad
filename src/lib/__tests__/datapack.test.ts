import { describe, expect, test } from "bun:test";
import nacl from "tweetnacl";
import { b32encode } from "../license";
import { canonicalJson, signDataPack, verifyDataPack, type DataPack } from "../datapack";

const pack: DataPack = {
  kind: "directory",
  version: 1,
  created_at: "2026-11-25T00:00:00Z",
  rows: [{ kind: "clinic", name: "Test Clinic", address: "Sylhet" }],
};

describe("canonicalJson", () => {
  test("is key-order independent", () => {
    expect(canonicalJson({ b: 1, a: 2 })).toBe(canonicalJson({ a: 2, b: 1 }));
  });
  test("drops undefined values", () => {
    expect(canonicalJson({ a: 1, b: undefined })).toBe('{"a":1}');
  });
});

describe("signDataPack/verifyDataPack", () => {
  const kp = nacl.sign.keyPair();
  const signed = signDataPack(pack, kp.secretKey);

  test("verifies a correctly signed pack", () => {
    const r = verifyDataPack(signed, b32encode(kp.publicKey));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.pack.rows).toHaveLength(1);
  });

  test("rejects a tampered pack", () => {
    const tampered = { ...signed, pack: { ...pack, version: 99 } };
    const r = verifyDataPack(tampered, b32encode(kp.publicKey));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("not signed");
  });

  test("rejects a wrong public key", () => {
    const other = nacl.sign.keyPair();
    const r = verifyDataPack(signed, b32encode(other.publicKey));
    expect(r.ok).toBe(false);
  });

  test("rejects garbage input", () => {
    expect(verifyDataPack(null, b32encode(kp.publicKey)).ok).toBe(false);
    expect(verifyDataPack({ pack }, b32encode(kp.publicKey)).ok).toBe(false);
  });
});
