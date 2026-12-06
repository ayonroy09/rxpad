import { test, expect } from "vitest";
import nacl from "tweetnacl";
import { signLicense, verifyLicense, b32encode, MASTER_DEVICE } from "../license";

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

test("a master key activates any device, but only as the plan that was signed", () => {
  const master = signLicense(kp.secretKey, MASTER_DEVICE, "admin", null);
  for (const device of ["00000000", "3F2A11BC"]) {
    const result = verifyLicense(pub, device, master);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.info.plan).toBe("admin");
  }
  const clinic = signLicense(kp.secretKey, "1A2B3C4D", "clinic", null);
  const forged = verifyLicense(pub, "1A2B3C4D", clinic.slice(0, 4) + "B" + clinic.slice(5));
  expect(forged.ok).toBe(false);
});

test("a tampered or truncated key is rejected", () => {
  const key = signLicense(kp.secretKey, "3F2A11BC", "clinic", null);
  expect(verifyLicense(pub, "3F2A11BC", key.slice(0, key.length - 6)).ok).toBe(false);
  const flipped = key.slice(0, 4) + (key[4] === "A" ? "B" : "A") + key.slice(5);
  expect(verifyLicense(pub, "3F2A11BC", flipped).ok).toBe(false);
  expect(verifyLicense(pub, "3F2A11BC", "NOT-A-KEY").ok).toBe(false);
});

test("an expiring key works before its date and is refused after it", () => {
  const key = signLicense(kp.secretKey, "3F2A11BC", "clinic", "2026-06-01");
  const before = verifyLicense(pub, "3F2A11BC", key, Date.parse("2026-05-01T00:00:00Z"));
  expect(before.ok).toBe(true);
  if (before.ok) expect(before.info.expiresOn).toBe("2026-06-01");
  const after = verifyLicense(pub, "3F2A11BC", key, Date.parse("2026-07-01T00:00:00Z"));
  expect(after.ok).toBe(false);
});

// A Worker deployed without SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY bindings
// used to throw before reaching the database, which surfaced as "Admins only"
// on the Licenses and Data Centre pages. The build-time values must carry it.
test("server supabase env falls back to the values baked in at build time", async () => {
  const { resolveSupabaseServerEnv } = await import("../server-env");
  const built = { builtUrl: "https://built.supabase.co", builtKey: "sb_publishable_built" };

  const noRuntime = resolveSupabaseServerEnv({ runtime: {}, ...built });
  expect(noRuntime.url).toBe("https://built.supabase.co");
  expect(noRuntime.key).toBe("sb_publishable_built");
  expect(noRuntime.missing).toEqual([]);

  const withRuntime = resolveSupabaseServerEnv({
    runtime: {
      SUPABASE_URL: "https://runtime.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_rt",
    },
    ...built,
  });
  expect(withRuntime.url).toBe("https://runtime.supabase.co");
  expect(withRuntime.key).toBe("sb_publishable_rt");

  const empty = resolveSupabaseServerEnv({ runtime: {} });
  expect(empty.missing).toEqual(["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY"]);
});

test("a signed-in clinic account licenses its own device, and admins default to admin unless issuing clinic", async () => {
  const { resolveLicensePlan } = await import("../license");
  expect(resolveLicensePlan(undefined, false)).toBe("clinic");
  expect(resolveLicensePlan("clinic", false)).toBe("clinic");
  expect(resolveLicensePlan("admin", false)).toBeNull();
  expect(resolveLicensePlan("admin", true)).toBe("admin");
  expect(resolveLicensePlan(undefined, true)).toBe("admin");
  expect(resolveLicensePlan("clinic", true)).toBe("clinic");
});

test("an active master key licenses a device whose own key was revoked", async () => {
  const { pickLicenseRow, formatDevice } = await import("../license");
  const device = "1A2B3C4D";
  const rows = [
    {
      device_code: formatDevice(device),
      license_key: "OLD",
      revoked_at: "2026-11-27T10:00:00Z",
      issued_at: "2026-11-27T10:00:00Z",
    },
    {
      device_code: "MASTER (any device)",
      license_key: "MASTER",
      revoked_at: null,
      issued_at: "2026-11-28T08:00:00Z",
    },
  ];
  expect(pickLicenseRow(rows, device)?.license_key).toBe("MASTER");
});

test("revoked and expired rows never license a phone", async () => {
  const { pickLicenseRow, formatDevice } = await import("../license");
  const device = "1A2B3C4D";
  const today = "2026-11-28";
  expect(
    pickLicenseRow(
      [
        {
          device_code: formatDevice(device),
          license_key: "OLD",
          revoked_at: "2026-11-27T10:00:00Z",
        },
      ],
      device,
      today,
    ),
  ).toBeUndefined();
  expect(
    pickLicenseRow(
      [{ device_code: formatDevice(device), license_key: "OLD", expires_on: "2026-11-01" }],
      device,
      today,
    ),
  ).toBeUndefined();
  expect(
    pickLicenseRow(
      [{ device_code: formatDevice(device), license_key: "LIVE", expires_on: today }],
      device,
      today,
    )?.license_key,
  ).toBe("LIVE");
});

test("the device's own active key wins over the master key, legacy hex labels still match", async () => {
  const { pickLicenseRow } = await import("../license");
  const device = "1A2B3C4D";
  const rows = [
    {
      device_code: "MASTER (any device)",
      license_key: "MASTER",
      issued_at: "2026-11-28T08:00:00Z",
    },
    { device_code: "1A2B3C4D", license_key: "OWN", issued_at: "2026-11-20T08:00:00Z" },
  ];
  expect(pickLicenseRow(rows, device)?.license_key).toBe("OWN");
  expect(
    pickLicenseRow(
      [{ device_code: device, license_key: "LEGACY", issued_at: "2026-11-20T08:00:00Z" }],
      device,
    )?.license_key,
  ).toBe("LEGACY");
});
