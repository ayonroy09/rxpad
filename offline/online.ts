import { toEmail } from "@/lib/credentials";
import { MASTER_LABEL, formatDevice, pickLicenseRow, type LicenseRow } from "@/lib/license";
import { mergeDoctorProfile } from "@/lib/profile-templates";
import type { DoctorProfile } from "@/lib/rx-types";
import { getKv, setKv } from "./db";
import { onlineBaseUrl } from "./online-url";
import { deactivate } from "./licensing";

// The offline app never imports the Supabase client or server functions — owner
// sign-in talks to the same Supabase project the website uses, over plain
// authenticated REST with the publishable key, only when the owner asks for it.
type EnvRecord = Record<string, string | undefined>;
const env = ((import.meta as { env?: EnvRecord }).env ?? {}) as EnvRecord;
const testEnv = globalThis as unknown as { __rxpadTestEnv?: EnvRecord };
let SUPABASE_URL = String(
  testEnv.__rxpadTestEnv?.VITE_SUPABASE_URL ?? env.VITE_SUPABASE_URL ?? "",
).replace(/\/$/, "");
let SUPABASE_KEY = String(
  testEnv.__rxpadTestEnv?.VITE_SUPABASE_PUBLISHABLE_KEY ?? env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "",
);
// The owner's website. Pull asks it to issue this device's license key when the
// server has none yet, so sign-in alone is enough to activate the app.
//
// Resolved on every use, not at module load: the tests inject
// `__rxpadTestEnv` from their own module after the imports have run, so a
// load-time read saw an empty address and every site call silently gave up.
function siteUrl(): string {
  return onlineBaseUrl(testEnv.__rxpadTestEnv?.VITE_ONLINE_URL ?? env.VITE_ONLINE_URL ?? "");
}
const KV_SESSION = "owner-session";

/** The clinic website's address (no trailing slash), for the in-app admin panel. */
export function onlineSiteUrl(): string {
  return siteUrl();
}

/** Shown when the server says this device's key was taken away by an admin. */
export const LICENSE_REVOKED_MESSAGE =
  "This phone's license was revoked. Sign in with the owner account (an active master key licenses every device) or paste a new key, then try again.";

export type LicenseState = {
  device: string;
  status: "active" | "revoked" | "expired" | "none";
  plan: string | null;
  expiresOn: string | null;
  issuedAt: string | null;
  revokedAt: string | null;
  reason: string | null;
};

export const onlineConfigured = () => Boolean(SUPABASE_URL && SUPABASE_KEY);

const KV_CONFIG = "online-config";
// Only a launch that actually settled the settings counts as checked: an
// attempt that failed (no network yet at cold start) is retried on the next
// call instead of leaving the app stuck on "not configured" until a restart.
let configChecked = false;
let configInFlight: Promise<void> | null = null;

/**
 * Public Supabase settings, refreshed from the website once per launch.
 *
 * The build bakes a copy, but the publishable key can be rotated on the server
 * at any time. When the phone can reach the website it uses the current values
 * (cached for the next offline launch), so an installed app keeps working
 * through a rotation without anyone rebuilding the APK.
 */
async function ensureOnlineConfig(): Promise<void> {
  if (configChecked) return;
  configInFlight ??= (async () => {
    let settled = false;
    try {
      const cached = await getKv<{ url?: string; key?: string }>(KV_CONFIG);
      if (cached?.key) {
        SUPABASE_URL = String(cached.url || SUPABASE_URL).replace(/\/$/, "");
        SUPABASE_KEY = String(cached.key);
      }
    } catch {
      /* no cache yet */
    }
    const site = siteUrl();
    if (!site) {
      // Nothing to ask: the baked values are all this build will ever have.
      settled = true;
    } else {
      try {
        const res = await fetch(`${site}/api/config`, {
          headers: { Accept: "application/json" },
        });
        if (res.ok) {
          const data = (await res.json()) as { url?: string; key?: string };
          if (data.key) {
            SUPABASE_URL = String(data.url || SUPABASE_URL).replace(/\/$/, "");
            SUPABASE_KEY = String(data.key);
            await setKv(KV_CONFIG, { url: SUPABASE_URL, key: SUPABASE_KEY });
            settled = true;
          }
        }
      } catch {
        /* offline: keep the baked or cached values, and try again next time */
      }
    }
    if (settled) configChecked = true;
  })().finally(() => {
    configInFlight = null;
  });
  await configInFlight;
}

/** Forgets the cached settings so the next call fetches them again. */
async function dropCachedConfig(): Promise<void> {
  configChecked = false;
  try {
    await setKv(KV_CONFIG, null);
  } catch {
    /* nothing cached */
  }
}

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

async function authPost(
  grant: "password" | "refresh_token",
  body: Record<string, unknown>,
): Promise<Response> {
  return fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=${grant}`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(body),
  });
}

/** True when Supabase rejected the publishable key, not the credentials. */
function isBadApiKey(status: number, data: AuthResponse): boolean {
  const msg = data.error_description ?? data.msg ?? data.message ?? "";
  return status === 401 && /invalid api key|no api key/i.test(msg);
}

export async function ownerSignIn(username: string, password: string): Promise<OwnerSession> {
  const email = toEmail(username);
  if (!email) throw new Error("Type your username first");
  await ensureOnlineConfig();
  if (!onlineConfigured()) throw new Error("Online sign-in is not configured in this build");
  let res = await authPost("password", { email, password });
  let data = (await res.json().catch(() => ({}))) as AuthResponse;
  if (isBadApiKey(res.status, data)) {
    // The key baked into the app or cached from an earlier launch was rotated.
    // Ask the website for the current one instead of telling the owner to rebuild.
    await dropCachedConfig();
    await ensureOnlineConfig();
    res = await authPost("password", { email, password });
    data = (await res.json().catch(() => ({}))) as AuthResponse;
  }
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

let refreshInFlight: Promise<OwnerSession | null> | null = null;

/** Returns a session whose token is not about to expire, refreshing if needed. */
export async function ensureFreshSession(): Promise<OwnerSession | null> {
  const session = await getOwnerSession();
  if (!session) return null;
  const fresh = session.expires_at > Math.floor(Date.now() / 1000) + 60;
  if (fresh) return session;
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      await ensureOnlineConfig();
      if (!onlineConfigured()) return null;
      let res: Response;
      try {
        res = await authPost("refresh_token", { refresh_token: session.refresh_token });
      } catch {
        // No network: keep the stored session so an offline clinic day does not log
        // the owner out; the next launch with a connection refreshes it.
        return null;
      }
      const data = (await res.json().catch(() => ({}))) as AuthResponse;
      if (!res.ok || !data.access_token || !data.refresh_token) {
        if (res.ok || res.status === 400 || res.status === 401) await setKv(KV_SESSION, null);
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
    })().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

/** True when the signed-in account has the database `admin` role. */
export async function isClinicAdmin(): Promise<boolean> {
  const session = await ensureFreshSession();
  if (!session) return false;
  await ensureOnlineConfig();
  if (!onlineConfigured()) return false;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/has_role`, {
      method: "POST",
      headers: { ...authHeaders(session), Accept: "application/json" },
      body: JSON.stringify({ _user_id: session.user_id, _role: "admin" }),
    });
    if (!res.ok) return false;
    return Boolean(await res.json());
  } catch {
    return false;
  }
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
 * Any signed-in account is authorized for its own device; the route signs with
 * the server-side seed, so the app never needs the signing key. A revoked
 * device is refused here — that is how a revocation reaches the phone.
 */
async function issueDeviceKey(
  session: OwnerSession,
  device: string,
): Promise<{ license_key: string; plan: string } | null> {
  const site = siteUrl();
  if (!site) return null;
  let res: Response;
  try {
    res = await fetch(`${site}/api/license`, {
      method: "POST",
      headers: authHeaders(session),
      body: JSON.stringify({ device, note: "Issued from the app" }),
    });
  } catch {
    return null; // offline: keep using the key the phone already has
  }
  const data = (await res.json().catch(() => ({}))) as {
    key?: string;
    plan?: string;
    code?: string;
    error?: string;
  };
  if (res.status === 403 && data.code === "revoked") {
    throw new Error(data.error || LICENSE_REVOKED_MESSAGE);
  }
  if (!res.ok || !data.key) return null;
  return { license_key: data.key, plan: data.plan ?? "clinic" };
}

/**
 * The server's view of this device's license. Returns null when the site cannot
 * be reached (the app then keeps its locally verified key — offline use wins).
 */
export async function licenseStatus(device: string): Promise<LicenseState | null> {
  const site = siteUrl();
  if (!site) return null;
  const session = await ensureFreshSession();
  if (!session) return null;
  try {
    const res = await fetch(`${site}/api/license?device=${encodeURIComponent(device)}`, {
      headers: authHeaders(session),
    });
    if (!res.ok) return null;
    return (await res.json()) as LicenseState;
  } catch {
    return null;
  }
}

/** Files a password-reset request the admin sees on the website's Logins page. */
export async function requestPasswordReset(username: string, message: string): Promise<void> {
  const email = toEmail(username);
  if (!email) throw new Error("Type your username first");
  await ensureOnlineConfig();
  if (!onlineConfigured()) throw new Error("Online requests are not configured in this build");
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/submit_password_reset`, {
      method: "POST",
      headers: { ...authHeaders(), Accept: "application/json" },
      body: JSON.stringify({
        _username: email,
        _device_code: null,
        _message:
          String(message ?? "")
            .trim()
            .slice(0, 500) || null,
      }),
    });
  } catch {
    throw new Error("No internet — ask the clinic owner to reset it from the website");
  }
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(data.message || `Could not send the request (${res.status})`);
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
  await ensureOnlineConfig();
  const session = await ensureFreshSession();
  if (!session) throw new Error("Not signed in");

  // Ask the server first: a revoked device must not reuse the key it already
  // holds, even though the key itself still verifies offline. The server reads
  // an admin's active master key, so the owner is never locked out by an old
  // device row that was revoked before the master key was issued.
  const state = await licenseStatus(device);
  if (state?.status === "revoked") {
    await deactivate();
    throw new Error(LICENSE_REVOKED_MESSAGE);
  }

  // issueLicense stores device_code as the formatted label (RXBN-XXXX-XXXX) and
  // a master key as "MASTER (any device)". Older rows kept the raw hex, so
  // match all three. Only unrevoked, unexpired rows may license the app:
  // reactivating with a revoked key is what kept a new master key unusable.
  const labels = [formatDevice(device), MASTER_LABEL, device].map((l) => encodeURIComponent(l));
  const rows = await restGet<LicenseRow>(
    session,
    "licenses",
    `select=device_code,license_key,plan,expires_on,revoked_at,issued_at&order=issued_at.desc&or=(${labels.map((l) => `device_code.eq.${l}`).join(",")})`,
  );
  let key = pickLicenseRow(rows, device);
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
    } catch {
      /* An expired or mismatched local key should not block the profile pull. */
    }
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
    const merged = mergeDoctorProfile(local, remote, session.user_id);
    await setKv("doctor", merged);
    savedProfile = true;
  }
  return { activated, profile: savedProfile };
}
