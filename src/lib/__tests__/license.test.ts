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
    runtime: { SUPABASE_URL: "https://runtime.supabase.co", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_rt" },
    ...built,
  });
  expect(withRuntime.url).toBe("https://runtime.supabase.co");
  expect(withRuntime.key).toBe("sb_publishable_rt");

  const empty = resolveSupabaseServerEnv({ runtime: {} });
  expect(empty.missing).toEqual(["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY"]);
});

test("a signed-in clinic account licenses its own device, never the admin plan", async () => {
  const { resolveLicensePlan } = await import("../license");
  expect(resolveLicensePlan(undefined, false)).toBe("clinic");
  expect(resolveLicensePlan("clinic", false)).toBe("clinic");
  expect(resolveLicensePlan("admin", false)).toBeNull();
  expect(resolveLicensePlan("admin", true)).toBe("admin");
  expect(resolveLicensePlan(undefined, true)).toBe("clinic");
});
