// Clinic admin inside the app: the same operations the website's Licenses and
// Logins pages perform, over the owner's authenticated session. Everything here
// is authorized by the database itself (RLS + admin-gated RPCs), so a non-admin
// sign-in simply gets nothing back.
import { toEmail } from "@/lib/credentials";
import { formatDevice, normalizeDevice } from "@/lib/license";
import {
  ensureFreshSession,
  onlineSiteUrl,
  restCall,
  type OwnerSession,
} from "./online";

export type LicenseRow = {
  id: string;
  device_code: string;
  plan: string;
  expires_on: string | null;
  note: string | null;
  license_key: string | null;
  issued_at: string;
  revoked_at: string | null;
  revoke_reason: string | null;
  owner_email: string | null;
};

export type UserRow = {
  user_id: string;
  email: string;
  role: "admin" | "doctor";
  last_sign_in_at: string | null;
  created_at: string;
  active: boolean;
  is_self: boolean;
};

export type ResetRequest = {
  id: string;
  request_email: string;
  device_code: string | null;
  message: string | null;
  status: "pending" | "done" | "dismissed";
  created_at: string;
};

export type AdminSnapshot = {
  licenses: LicenseRow[];
  users: UserRow[];
  requests: ResetRequest[];
};

async function adminSession(): Promise<OwnerSession> {
  const session = await ensureFreshSession();
  if (!session) throw new Error("Sign in as the clinic owner to manage the clinic.");
  return session;
}

async function errorText(res: Response): Promise<string> {
  const raw = await res.text().catch(() => "");
  if (!raw) return `The server refused that (${res.status})`;
  try {
    const data = JSON.parse(raw) as { message?: string; error?: string; details?: string };
    return data.error || data.message || data.details || `The server refused that (${res.status})`;
  } catch {
    return raw.slice(0, 200);
  }
}

async function rpc<T>(session: OwnerSession, fn: string, body: Record<string, unknown> = {}) {
  const res = await restCall(session, `rpc/${fn}`, "", {
    method: "POST",
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await errorText(res));
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

/** True when this account holds the admin role. */
export async function isClinicAdmin(session?: OwnerSession): Promise<boolean> {
  const s = session ?? (await ensureFreshSession());
  if (!s) return false;
  try {
    return (await rpc<boolean>(s, "has_role", { _user_id: s.user_id, _role: "admin" })) === true;
  } catch {
    return false;
  }
}

export async function loadAdminSnapshot(): Promise<AdminSnapshot> {
  const session = await adminSession();
  const [licenses, users, requests] = await Promise.all([
    rpc<LicenseRow[]>(session, "admin_license_directory"),
    rpc<UserRow[]>(session, "admin_user_directory"),
    readRequests(session),
  ]);
  return { licenses: licenses ?? [], users: users ?? [], requests };
}

async function readRequests(session: OwnerSession): Promise<ResetRequest[]> {
  const res = await restCall(
    session,
    "password_reset_requests",
    "select=id,request_email,device_code,message,status,created_at&status=eq.pending&order=created_at.desc&limit=50",
  );
  if (!res.ok) throw new Error(await errorText(res));
  return (await res.json()) as ResetRequest[];
}

export type IssueResult = { device: string; key: string; plan: string; reused: boolean };

/**
 * Issues (or hands back) a key through the website, which is the only place that
 * holds the signing seed. `device` may be "*" for the master key.
 */
export async function issueKey(deviceInput: string, plan: string, note: string): Promise<IssueResult> {
  const session = await adminSession();
  const raw = deviceInput.trim();
  if (raw !== "*" && !normalizeDevice(raw)) {
    throw new Error("A device code looks like RXBN-1A2B-3C4D.");
  }
  const device = raw === "*" ? "*" : formatDevice(normalizeDevice(raw) ?? "");
  const site = onlineSiteUrl();
  if (!site) throw new Error("This build has no clinic website address.");
  const res = await fetch(`${site}/api/license`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ device, plan, note: note.slice(0, 200) || "Issued from the app" }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    key?: string;
    device?: string;
    plan?: string;
    reused?: boolean;
    error?: string;
  };
  if (!res.ok || !data.key) throw new Error(data.error || `Could not issue a key (${res.status})`);
  return {
    device: data.device ?? device,
    key: data.key,
    plan: data.plan ?? plan,
    reused: Boolean(data.reused),
  };
}

async function patchLicense(
  session: OwnerSession,
  id: string,
  body: Record<string, unknown>,
  filter: string,
): Promise<void> {
  const res = await restCall(session, "licenses", `id=eq.${encodeURIComponent(id)}&${filter}`, {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await errorText(res));
  const rows = (await res.json().catch(() => [])) as unknown[];
  if (!Array.isArray(rows) || rows.length === 0) throw new Error("That license already changed.");
}

/** Takes the key away: the device locks the next time it can reach the server. */
export async function revokeKey(row: LicenseRow, reason: string): Promise<void> {
  const session = await adminSession();
  await patchLicense(
    session,
    row.id,
    {
      revoked_at: new Date().toISOString(),
      revoked_by: session.user_id,
      revoke_reason: reason.trim().slice(0, 200) || "Revoked by the administrator",
    },
    "revoked_at=is.null",
  );
}

export async function restoreKey(row: LicenseRow): Promise<void> {
  const session = await adminSession();
  await patchLicense(
    session,
    row.id,
    { revoked_at: null, revoked_by: null, revoke_reason: "" },
    "revoked_at=not.is.null",
  );
}

/**
 * Removes the row for good. Revoke is the reversible one; delete is not.
 * A phone that still holds the key licenses itself again on its next sign-in.
 */
export async function deleteKey(row: LicenseRow): Promise<void> {
  const session = await adminSession();
  await rpc<void>(session, "admin_delete_license", { _id: row.id });
}

export async function setPassword(email: string, password: string): Promise<void> {
  const session = await adminSession();
  await rpc(session, "admin_set_password", { _email: email, _new_password: password });
}

export async function createLogin(username: string, password: string, role: "doctor" | "admin") {
  const session = await adminSession();
  const email = toEmail(username);
  if (!email) throw new Error("Type a username first.");
  await rpc(session, "admin_create_user", { _email: email, _password: password, _role: role });
  return email;
}

export async function setLoginActive(email: string, active: boolean): Promise<void> {
  const session = await adminSession();
  await rpc(session, "admin_set_user_active", { _email: email, _active: active });
}

export async function setLoginRole(email: string, role: "doctor" | "admin"): Promise<void> {
  const session = await adminSession();
  await rpc(session, "admin_set_user_role", { _email: email, _role: role });
}

export async function signOutLogin(email: string): Promise<void> {
  const session = await adminSession();
  await rpc(session, "admin_sign_out_user", { _email: email });
}

export async function resolveRequest(
  request: ResetRequest,
  status: "done" | "dismissed",
): Promise<void> {
  const session = await adminSession();
  const res = await restCall(session, "password_reset_requests", `id=eq.${request.id}`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ status, handled_at: new Date().toISOString() }),
  });
  if (!res.ok) throw new Error(await errorText(res));
}
