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
export type AdminSnapshot = { licenses: LicenseRow[]; users: UserRow[]; requests: ResetRequest[] };
export type IssueResult = { device: string; key: string; plan: string; reused: boolean };

const snapshot: AdminSnapshot = {
  licenses: [
    {
      id: "1",
      device_code: "RXBN-7EA4-C160",
      plan: "clinic",
      expires_on: "2027-11-28",
      note: "Dr. Karim — Mirpur clinic",
      license_key: "RXBN-7EA4-C160-RXBN-6YQ8-M2ZP",
      issued_at: "2026-11-20T09:12:00Z",
      revoked_at: null,
      revoke_reason: null,
      owner_email: "karim@example.com",
    },
    {
      id: "2",
      device_code: "*",
      plan: "admin",
      expires_on: null,
      note: "Master key",
      license_key: null,
      issued_at: "2026-11-01T08:00:00Z",
      revoked_at: null,
      revoke_reason: null,
      owner_email: null,
    },
    {
      id: "3",
      device_code: "RXBN-2QH7-P93K",
      plan: "clinic",
      expires_on: "2027-02-01",
      note: "Reception tablet",
      license_key: null,
      issued_at: "2026-11-10T11:30:00Z",
      revoked_at: "2026-11-25T14:05:00Z",
      revoke_reason: "Tablet replaced",
      owner_email: "reception@example.com",
    },
  ],
  users: [
    {
      user_id: "a1",
      email: "admin@rxpad.test",
      role: "admin",
      last_sign_in_at: "2026-11-28T09:40:00Z",
      created_at: "2026-11-01T08:00:00Z",
      active: true,
      is_self: true,
    },
    {
      user_id: "b2",
      email: "doctor.karim",
      role: "doctor",
      last_sign_in_at: "2026-11-27T17:12:00Z",
      created_at: "2026-11-05T10:00:00Z",
      active: true,
      is_self: false,
    },
    {
      user_id: "c3",
      email: "doctor.rahman",
      role: "doctor",
      last_sign_in_at: null,
      created_at: "2026-11-22T12:00:00Z",
      active: false,
      is_self: false,
    },
  ],
  requests: [
    {
      id: "r1",
      request_email: "doctor.rahman",
      device_code: "RXBN-5KD2-8WQT",
      message: "New phone, forgot the password",
      status: "pending",
      created_at: "2026-11-28T07:15:00Z",
    },
  ],
};

export async function isClinicAdmin(): Promise<boolean> {
  return true;
}
export async function loadAdminSnapshot(): Promise<AdminSnapshot> {
  return snapshot;
}
export async function issueKey(device: string, plan: string): Promise<IssueResult> {
  return { device, key: `${device}-RXBN-NEWK-EY01`, plan, reused: false };
}
export async function revokeKey(): Promise<void> {}
export async function restoreKey(): Promise<void> {}
export async function setPassword(): Promise<void> {}
export async function createLogin(): Promise<void> {}
export async function setLoginActive(): Promise<void> {}
export async function setLoginRole(): Promise<void> {}
export async function signOutLogin(): Promise<void> {}
export async function resolveRequest(): Promise<void> {}
