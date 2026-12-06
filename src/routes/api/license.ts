import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  MASTER_DEVICE,
  formatDevice,
  normalizeDevice,
  resolveLicensePlan,
  signLicense,
} from "@/lib/license";
import { licenseKeyPair } from "@/lib/license-signing";
import { supabaseServerEnv } from "@/lib/server-env";
import type { Database } from "@/integrations/supabase/types";

/**
 * POST /api/license  { device: "RXBN-1A2B-3C4D" | "*", plan?: "clinic" | "admin" }
 * GET  /api/license?device=RXBN-1A2B-3C4D
 *
 * POST issues the offline license for a device. Any signed-in account may
 * license its own device (clinic plan): that is what makes app sign-in
 * self-service — the doctor types username + password once and the pad unlocks.
 * Admins can additionally issue for any device, the master key and the admin
 * plan. The key is recorded in `licenses` through `claim_license`, so every
 * self-service key can later be revoked. A revoked device is refused with 403
 * and never receives a key again until an admin restores it.
 *
 * GET reports the current state of a device (active / revoked / expired / none)
 * so the app can lock itself at its next connection. It never returns the key.
 *
 * Authorization: Bearer <Supabase access token> of any role.
 */

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Max-Age": "86400",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS },
  });
}

type LicenseState = {
  device_code: string;
  plan: "clinic" | "admin";
  expires_on: string | null;
  issued_at: string;
  revoked_at: string | null;
  revoke_reason: string | null;
};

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

function stateOf(row: LicenseState | undefined) {
  if (!row) return "none" as const;
  if (row.revoked_at) return "revoked" as const;
  if (row.expires_on && Date.parse(row.expires_on) < Date.now() - 86_400_000)
    return "expired" as const;
  return "active" as const;
}

async function readState(supabase: SupabaseClient<Database>, label: string) {
  const { data, error } = await supabase.rpc("license_status", { _device: label });
  if (error) return { row: undefined, error };
  const rows = (data ?? []) as LicenseState[];
  return { row: rows[0], error: null };
}

export const Route = createFileRoute("/api/license")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: CORS }),
      GET: async ({ request }) => {
        const raw = String(new URL(request.url).searchParams.get("device") ?? "").trim();
        const device = raw === "*" ? MASTER_DEVICE : normalizeDevice(raw);
        if (!device) return json({ error: "Device code should look like RXBN-1A2B-3C4D." }, 400);
        const label = device === MASTER_DEVICE ? "MASTER (any device)" : formatDevice(device);

        const auth = await authenticate(request);
        if (auth.error) return auth.error;
        if (!auth.supabase) return json({ error: "Sign in first." }, 401);

        const { row, error } = await readState(auth.supabase, label);
        if (error) return json({ error: error.message }, 500);
        return json({
          // For the owner an active master key governs the device, so report the
          // row that actually decided the status instead of the label we asked for.
          device: row?.device_code ?? label,
          status: stateOf(row),
          plan: row?.plan ?? null,
          expiresOn: row?.expires_on ?? null,
          issuedAt: row?.issued_at ?? null,
          revokedAt: row?.revoked_at ?? null,
          reason: row?.revoke_reason ?? null,
        });
      },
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
        if (!supabase) return json({ error: "Sign in first." }, 401);

        // A non-admin may only license a real device (never the master key) and
        // only on the clinic plan — that is the self-service path from the app.
        const plan = resolveLicensePlan(body.plan, isAdmin);
        if (!plan) return json({ error: "Only an admin can issue that license." }, 403);
        if (!isAdmin && device === MASTER_DEVICE) {
          return json({ error: "Only an admin can issue that license." }, 403);
        }

        const { row, error: stateError } = await readState(supabase, label);
        if (stateError) return json({ error: stateError.message }, 500);
        if (row?.revoked_at) {
          return json(
            {
              error:
                "This device's license was revoked by the administrator. Ask them to restore it, then sign in again.",
              code: "revoked",
              revokedAt: row.revoked_at,
              reason: row.revoke_reason,
            },
            403,
          );
        }

        let key: string;
        try {
          const kp = await licenseKeyPair();
          key = signLicense(kp.secretKey, device, plan, null);
        } catch (e) {
          return json({ error: e instanceof Error ? e.message : "Could not sign license" }, 500);
        }

        // claim_license records the key and returns the active one if the device
        // already had an unrevoked, unexpired license, so keys stay stable and
        // every issued key is revocable.
        const { data: claimed, error: claimError } = await supabase.rpc("claim_license", {
          _device_code: label,
          _license_key: key,
          _plan: plan,
          _note: String(
            body.note ?? (isAdmin ? "Issued from the admin page" : "Self-service app sign-in"),
          ).slice(0, 200),
        });
        if (claimError) {
          return json({ error: `Could not record license: ${claimError.message}` }, 500);
        }
        const saved = (
          (claimed ?? []) as {
            license_key: string;
            plan: string;
            expires_on: string | null;
            created: boolean;
          }[]
        )[0];
        if (!saved) return json({ error: "Could not record license." }, 500);

        return json(
          {
            key: saved.license_key,
            device: label,
            plan: saved.plan,
            expiresOn: saved.expires_on,
            reused: !saved.created,
          },
          saved.created ? 201 : 200,
        );
      },
    },
  },
});
