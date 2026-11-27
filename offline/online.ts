import { toEmail } from "@/lib/credentials";
import { formatDevice } from "@/lib/license";
import type { DoctorProfile } from "@/lib/rx-types";
import { getKv, setKv } from "./db";

// The offline app never imports the Supabase client or server functions — owner
// sign-in talks to the same Supabase project the website uses, over plain
// authenticated REST with the publishable key, only when the owner asks for it.
type EnvRecord = Record<string, string | undefined>;
const env = ((import.meta as { env?: EnvRecord }).env ?? {}) as EnvRecord;
const testEnv = globalThis as unknown as { __rxpadTestEnv?: EnvRecord };
const SUPABASE_URL = String(
  testEnv.__rxpadTestEnv?.VITE_SUPABASE_URL ?? env.VITE_SUPABASE_URL ?? "",
).replace(/\/$/, "");
const SUPABASE_KEY = String(
  testEnv.__rxpadTestEnv?.VITE_SUPABASE_PUBLISHABLE_KEY ?? env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "",
);
// The owner's website. Pull asks it to issue this device's license key when the
// server has none yet, so sign-in alone is enough to activate the app.
const ONLINE_URL = String(
  testEnv.__rxpadTestEnv?.VITE_ONLINE_URL ?? env.VITE_ONLINE_URL ?? "",
).replace(/\/$/, "");
const KV_SESSION = "owner-session";

export const onlineConfigured = () => Boolean(SUPABASE_URL && SUPABASE_KEY);

export type OwnerSession = {
  access_token: string;
  refresh_token: string;
  expires_at: number; // epoch seconds
  user_id: string;
  email: string;
};

type AuthResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  expires_at?: number;
  user?: { id?: string; email?: string };
  error_description?: string;
  msg?: string;
  message?: string;
};

function authHeaders(session?: OwnerSession): HeadersInit {
  const h: Record<string, string> = { apikey: SUPABASE_KEY, "Content-Type": "application/json" };
  if (session) h.Authorization = `Bearer ${session.access_token}`;
  return h;
}

function authError(res: AuthResponse, status: number): Error {
  const msg = res.error_description ?? res.msg ?? res.message;
  if (status === 400 && /invalid login credentials/i.test(msg ?? ""))
    return new Error("Wrong username or password");
  if (status === 400 && /email not confirmed/i.test(msg ?? ""))
    return new Error("This login is not confirmed yet");
  return new Error(msg || `Sign in failed (${status})`);
}

async function authPost(body: Record<string, unknown>): Promise<Response> {
  return fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(body),
  });
}

export async function ownerSignIn(username: string, password: string): Promise<OwnerSession> {
  if (!onlineConfigured()) throw new Error("Online sign-in is not configured in this build");
  const email = toEmail(username);
  if (!email) throw new Error("Type your username first");
  const res = await authPost({ email, password });
  const data = (await res.json().catch(() => ({}))) as AuthResponse;
  if (!res.ok) throw authError(data, res.status);
  if (!data.access_token || !data.refresh_token || !data.user?.id)
    throw new Error("Sign in failed: incomplete session from the server");
  const session: OwnerSession = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: data.expires_at ?? Math.floor(Date.now() / 1000) + (data.expires_in ?? 3600),
    user_id: data.user.id,
    email: data.user.email ?? email,
  };
  await setKv(KV_SESSION, session);
  return session;
}

export async function getOwnerSession(): Promise<OwnerSession | null> {
  return (await getKv<OwnerSession>(KV_SESSION)) ?? null;
}

/** Returns a session whose token is not about to expire, refreshing if needed. */
export async function ensureFreshSession(): Promise<OwnerSession | null> {
  const session = await getOwnerSession();
  if (!session) return null;
  const fresh = session.expires_at > Math.floor(Date.now() / 1000) + 60;
  if (fresh) return session;
  const res = await authPost({ refresh_token: session.refresh_token });
  const data = (await res.json().catch(() => ({}))) as AuthResponse;
  if (!res.ok || !data.access_token || !data.refresh_token) {
    await setKv(KV_SESSION, null);
    return null;
  }
  const next: OwnerSession = {
    ...session,
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: data.expires_at ?? Math.floor(Date.now() / 1000) + (data.expires_in ?? 3600),
  };
  await setKv(KV_SESSION, next);
  return next;
}

export async function ownerSignOut(): Promise<void> {
  const session = await getOwnerSession();
  if (session) {
    // Best effort: the token dies server-side; clearing the local record is what matters.
    await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
      method: "POST",
      headers: authHeaders(session),
      body: JSON.stringify({}),
    }).catch(() => {});
  }
  await setKv(KV_SESSION, null);
}

async function restGet<T>(session: OwnerSession, table: string, query: string): Promise<T[]> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${query}`, {
    headers: { ...authHeaders(session), Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`Could not read ${table} (${res.status})`);
  return (await res.json()) as T[];
}

/** One REST call to the project as the signed-in owner. Used by ./sync.ts. */
export function restCall(
  session: OwnerSession,
  table: string,
  query: string,
  init: RequestInit = {},
): Promise<Response> {
  const url = `${SUPABASE_URL}/rest/v1/${table}${query ? `?${query}` : ""}`;
  return fetch(url, {
    ...init,
    headers: {
      ...authHeaders(session),
      Accept: "application/json",
      ...((init.headers as Record<string, string>) ?? {}),
    },
  });
}

/**
 * Asks the owner's website to issue (or hand back) the license for this device.
 * The route is admin-only and signs with the server-side seed, so the app never
 * needs the signing key. Returns null when the site is unreachable or refuses.
 */
async function issueDeviceKey(
  session: OwnerSession,
  device: string,
): Promise<{ license_key: string; plan: string } | null> {
  if (!ONLINE_URL) return null;
  try {
    const res = await fetch(`${ONLINE_URL}/api/license`, {
      method: "POST",
      headers: authHeaders(session),
      body: JSON.stringify({ device, note: "Issued from the app" }),
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => ({}))) as { key?: string; plan?: string };
    return data.key ? { license_key: data.key, plan: data.plan ?? "clinic" } : null;
  } catch {
    return null;
  }
}

export type PullResult = { activated: boolean; profile: boolean };

/**
 * The point of owner sign-in: authorize this device to pull its data.
 * 1. The license key for this device, recorded when it was issued — the app
 *    activates itself with it (verified offline, Ed25519).
 * 2. The owner's clinic/doctor profile (watermark included), saved locally.
 */
export async function pullOwnerData(
  device: string,
  activate: (device: string, key: string) => Promise<unknown>,
): Promise<PullResult> {
  const session = await ensureFreshSession();
  if (!session) throw new Error("Not signed in");

  // issueLicense stores device_code as the formatted label (RXBN-XXXX-XXXX) and
  // a master key as "MASTER (any device)". Older rows kept the raw hex, so
  // match all three.
  const labels = [formatDevice(device), "MASTER (any device)", device].map((l) =>
    encodeURIComponent(l),
  );
  const rows = await restGet<{ license_key: string; plan: string }>(
    session,
    "licenses",
    `select=license_key,plan&order=issued_at.desc&or=(${labels.map((l) => `device_code.eq.${l}`).join(",")})`,
  );
  let key: { license_key: string; plan: string } | undefined =
    rows.find((r) => r.plan === "admin") ?? rows[0];
  if (!key?.license_key) {
    // No key on the server for this device yet: sign-in is the authorization,
    // so the website issues one now instead of leaving the app unlicensed.
    key = (await issueDeviceKey(session, device)) ?? undefined;
  }
  let activated = false;
  if (key?.license_key) {
    // An expired or mismatched key must not block the profile pull.
    try {
      await activate(device, key.license_key);
      activated = true;
    } catch {}
  }

  const profiles = await restGet<Partial<DoctorProfile>>(
    session,
    "doctor_profiles",
    `select=*&user_id=eq.${encodeURIComponent(session.user_id)}&order=updated_at.desc&limit=1`,
  );
  const remote = profiles[0];
  let savedProfile = false;
  if (remote) {
    const local = ((await getKv<Partial<DoctorProfile>>("doctor")) ?? {}) as DoctorProfile;
    // Server fields win; anything the server row leaves blank keeps its local value.
    const merged: DoctorProfile = { ...local, ...remote, user_id: local.user_id ?? session.user_id };
    await setKv("doctor", merged);
    savedProfile = true;
  }
  return { activated, profile: savedProfile };
}
