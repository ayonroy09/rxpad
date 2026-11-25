import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

type LicenseRow = Pick<
  Database["public"]["Tables"]["licenses"]["Row"],
  "id" | "device_code" | "plan" | "expires_on" | "note" | "license_key" | "issued_at"
>;

async function assertAdmin(context: { supabase: SupabaseClient<Database>; userId: string }) {
  const { data, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  if (error || !data) throw new Error("Admins only");
}

async function keyPair() {
  const seedText = process.env["LICENSE_SIGNING_SEED"];
  if (!seedText) throw new Error("License signing is not configured.");
  const nacl = (await import("tweetnacl")).default;
  const seed = nacl.hash(new TextEncoder().encode(seedText)).slice(0, 32);
  return nacl.sign.keyPair.fromSeed(seed);
}

export const getLicenseOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { b32encode } = await import("@/lib/license");
    const kp = await keyPair();
    const { data } = await context.supabase
      .from("licenses")
      .select("id, device_code, plan, expires_on, note, license_key, issued_at")
      .order("issued_at", { ascending: false })
      .limit(200);
    return { publicKey: b32encode(kp.publicKey), licenses: (data ?? []) as LicenseRow[] };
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
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: insertError } = await supabaseAdmin.from("licenses").insert({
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
