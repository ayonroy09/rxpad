import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { MASTER_DEVICE, formatDevice, normalizeDevice, resolveLicensePlan, signLicense } from "@/lib/license";
import { licenseKeyPair } from "@/lib/license-signing";
import { supabaseServerEnv } from "@/lib/server-env";
import type { Database } from "@/integrations/supabase/types";

/**
 * POST /api/license  { device: "RXBN-1A2B-3C4D" | "*", plan?: "clinic" | "admin" }
 *
 * Issues the offline license for a device. Any signed-in account may license
 * its own device (clinic plan): that is what makes app sign-in self-service —
 * the doctor types username + password once and the pad unlocks, with no key to
 * copy. Admins can additionally issue for any device, the master key and the
 * admin plan. Returns the existing key when one was already recorded.
 *
 * Authorization: Bearer <Supabase access token> of any role.
 */

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Max-Age": "86400",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS },
  });
}

async function authenticate(request: Request) {
  const { url, key, missing } = supabaseServerEnv();
  if (!url || !key) {
    return { error: json({ error: `Server is missing ${missing.join(", ")}` }, 500) };
  }
  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return { error: json({ error: "Sign in first." }, 401) };

  const supabase = createClient<Database>(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.auth.getClaims(token);
  const userId = data?.claims?.sub;
  if (error || !userId) return { error: json({ error: "Session expired — sign in again." }, 401) };

  const { data: isAdmin } = await supabase.rpc("has_role", {
    _user_id: userId,
    _role: "admin",
  });

  return { supabase, userId, isAdmin: Boolean(isAdmin) };
}

export const Route = createFileRoute("/api/license")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ request }) => {
        const body = (await request.json().catch(() => ({}))) as {
          device?: string;
          plan?: string;
          note?: string;
        };
        const raw = String(body.device ?? "").trim();
        const device = raw === "*" ? MASTER_DEVICE : normalizeDevice(raw);
        if (!device) {
          return json({ error: "Device code should look like RXBN-1A2B-3C4D." }, 400);
        }
        const label = device === MASTER_DEVICE ? "MASTER (any device)" : formatDevice(device);

        const auth = await authenticate(request);
        if (auth.error) return auth.error;
        const { supabase, userId, isAdmin } = auth;

        // A non-admin may only license a real device (never the master key) and
        // only on the clinic plan — that is the self-service path from the app.
        const plan = resolveLicensePlan(body.plan, isAdmin);
        if (!plan) return json({ error: "Only an admin can issue that license." }, 403);
        if (!isAdmin && device === MASTER_DEVICE) {
          return json({ error: "Only an admin can issue that license." }, 403);
        }

        const { data: existing } = await supabase
          .from("licenses")
          .select("license_key, plan, expires_on")
          .eq("device_code", label)
          .order("issued_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (existing?.license_key) {
          return json({
            key: existing.license_key,
            device: label,
            plan: existing.plan,
            expiresOn: existing.expires_on,
            reused: true,
          });
        }

        let key: string;
        try {
          const kp = await licenseKeyPair();
          key = signLicense(kp.secretKey, device, plan, null);
        } catch (e) {
          return json({ error: e instanceof Error ? e.message : "Could not sign license" }, 500);
        }

        // Recording is best effort: an admin row is expected to succeed, while a
        // clinic account may not have insert rights under row level security —
        // the signed key itself is what activates the phone.
        const { error: insertError } = await supabase.from("licenses").insert({
          device_code: label,
          plan,
          expires_on: null,
          note: String(body.note ?? (isAdmin ? "Issued from the admin page" : "Self-service app sign-in")).slice(0, 200),
          license_key: key,
          issued_by: userId,
        });
        if (insertError && isAdmin) {
          return json({ error: `Could not record license: ${insertError.message}` }, 500);
        }

        return json({ key, device: label, plan, expiresOn: null, reused: false }, 201);
      },
    },
  },
});
