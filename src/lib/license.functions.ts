import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type LicenseRow = {
  id: string;
  device_code: string;
  plan: "clinic" | "admin";
  expires_on: string | null;
  note: string;
  license_key: string;
  issued_at: string;
  revoked_at: string | null;
  revoke_reason: string;
  owner_email: string | null;
};

async function assertAdmin(context: { supabase: SupabaseClient<Database>; userId: string }) {
  const { data, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  if (error || !data) throw new Error("Admins only");
}

async function keyPair() {
  const { licenseKeyPair } = await import("@/lib/license-signing");
  return licenseKeyPair();
}

export const getLicenseOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { b32encode } = await import("@/lib/license");
    const kp = await keyPair();
    const sb = context.supabase as SupabaseClient<any>;
    const { data, error } = await sb.rpc("admin_license_directory");
    if (error) throw new Error(error.message);
    const licenses = (data ?? []) as LicenseRow[];
    return {
      publicKey: b32encode(kp.publicKey),
      licenses,
      active: licenses.filter((l) => !l.revoked_at).length,
      revoked: licenses.filter((l) => l.revoked_at).length,
    };
  });

export const issueLicense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: { device: string; plan: "clinic" | "admin"; expiresOn: string | null; note: string }) => d,
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { normalizeDevice, signLicense, formatDevice, MASTER_DEVICE } =
      await import("@/lib/license");
    const device = data.device.trim() === "*" ? MASTER_DEVICE : normalizeDevice(data.device);
    if (!device) throw new Error("Device code should look like RXBN-1A2B-3C4D.");
    // Only an explicit null means Lifetime — never silently turn a bad/empty date into a lifetime key.
    const expiresOn = data.expiresOn == null ? null : data.expiresOn;
    if (
      expiresOn !== null &&
      (typeof expiresOn !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(expiresOn) ||
        Number.isNaN(Date.parse(expiresOn)) ||
        new Date(Date.parse(expiresOn)).toISOString().slice(0, 10) !== expiresOn)
    ) {
      throw new Error("Choose a valid expiry date (YYYY-MM-DD) or select Lifetime.");
    }
    const plan = data.plan === "admin" ? "admin" : "clinic";
    const kp = await keyPair();
    const key = signLicense(kp.secretKey, device, plan, expiresOn);
    const { error: insertError } = await context.supabase.from("licenses").insert({
      device_code: device === MASTER_DEVICE ? "MASTER (any device)" : formatDevice(device),
      plan,
      expires_on: expiresOn,
      note: String(data.note ?? "").slice(0, 200),
      license_key: key,
      issued_by: context.userId,
    });
    if (insertError) throw new Error(`Could not record license: ${insertError.message}`);
    return { key };
  });

/**
 * Revoke every active key for one device. The app checks this state whenever it
 * is online (on start, and on every "Pull my data"), so a revoked phone locks
 * itself at its next connection instead of waiting for its key to expire.
 */
export const revokeLicense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string; device: string; reason: string }) => d)
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const sb = context.supabase as SupabaseClient<any>;
    const reason = String(data.reason ?? "").trim().slice(0, 200);
    const { data: rows, error } = await sb
      .from("licenses")
      .update({
        revoked_at: new Date().toISOString(),
        revoked_by: context.userId,
        revoke_reason: reason,
      })
      .eq("device_code", data.device.trim())
      .is("revoked_at", null)
      .select("id");
    if (error) throw new Error(error.message);
    const count = (rows ?? []).length;
    if (!count) throw new Error("That license is already revoked.");
    return { revoked: count };
  });

export const restoreLicense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const sb = context.supabase as SupabaseClient<any>;
    const { error, data: rows } = await sb
      .from("licenses")
      .update({ revoked_at: null, revoked_by: null, revoke_reason: "" })
      .eq("id", data.id)
      .select("id");
    if (error) throw new Error(error.message);
    if (!(rows ?? []).length) throw new Error("License not found.");
    return { restored: true };
  });

/**
 * Remove a key for good. Revoke switches a key off and can be undone with
 * Restore; delete cannot. The device simply licenses itself again on its next
 * sign-in (unless it was revoked, which still locks it).
 */
export const deleteLicense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const sb = context.supabase as SupabaseClient<any>;
    const { error } = await sb.rpc("admin_delete_license", { _id: data.id });
    if (error) throw new Error(error.message);
    return { deleted: true };
  });
