import { describe, expect, test } from "bun:test";
import { decryptBackup, encryptBackup, isEncryptedBackup } from "../backup-crypto";

describe("backup-crypto (.rxbak)", () => {
  test("round-trips a payload", async () => {
    const payload = JSON.stringify({ app: "rxpad", prescriptions: [1, 2, 3] });
    const enc = await encryptBackup(payload, "correct horse");
    expect(isEncryptedBackup(enc)).toBe(true);
    const dec = await decryptBackup(enc, "correct horse");
    expect(dec).toBe(payload);
  });

  test("rejects a wrong passphrase", async () => {
    const enc = await encryptBackup("secret", "right");
    expect(decryptBackup(enc, "wrong")).rejects.toThrow("Wrong passphrase");
  });

  test("refuses to encrypt without a passphrase", async () => {
    expect(encryptBackup("secret", "")).rejects.toThrow("passphrase");
  });

  test("asks for a passphrase on encrypted restore", async () => {
    const enc = await encryptBackup("secret", "p");
    expect(decryptBackup(enc, "")).rejects.toThrow("Enter its passphrase");
  });

  test("passes plain (legacy) backups through untouched", async () => {
    const plain = '{"app":"rxpad"}';
    expect(await decryptBackup(plain, "")).toBe(plain);
    expect(isEncryptedBackup(plain)).toBe(false);
  });
});
