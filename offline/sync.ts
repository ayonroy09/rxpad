/**
 * Device ↔ website sync for the offline app. The rule lives in src/lib/sync.ts;
 * this file only moves bytes:
 *
 *   read local (session) + read server  -> planSync -> push, pull
 *
 * Nothing here imports the Supabase client: it uses the owner's session token
 * over REST, like ./online.ts. Deletes are tombstones, never hard deletes, so a
 * delete on one device reaches the others. Only the signed-in account's rows
 * are visible, because every table has `auth.uid() = user_id` RLS.
 */
import { planSync, pruneTombstones, type SyncRecord } from "@/lib/sync";
import { mergeDoctorProfile } from "@/lib/profile-templates";
import type { DoctorProfile, Prescription } from "@/lib/rx-types";
import { db, getKv, setKv, type Patient } from "./db";
import { ensureFreshSession, onlineConfigured, restCall, type OwnerSession } from "./online";

const KV_DELETED_RX = "sync.deleted.prescriptions";
const KV_DELETED_PT = "sync.deleted.patients";
const KV_PROFILE_AT = "sync.profile.updated_at";
const PAGE = 500;
const PUSH_BATCH = 40;

type DeletedMap = Record<string, string>;
export type TableStats = { pushed: number; pulled: number };
export type SyncStats = { prescriptions: TableStats; patients: TableStats; profilePulled: boolean };

const isDeleted = <T extends SyncRecord>(r: T) => Boolean(r.deleted_at);

async function loadTombstones(key: string): Promise<DeletedMap> {
  return (await getKv<DeletedMap>(key)) ?? {};
}

/** Tombstones as sync records, so a delete travels like any other edit. */
function tombstonesAsRecords(map: DeletedMap): SyncRecord[] {
  return Object.entries(map).map(([client_id, at]) => ({
    client_id,
    updated_at: at,
    deleted_at: at,
  }));
}

async function markDeleted(key: string, id: string) {
  const map = await loadTombstones(key);
  map[id] = new Date().toISOString();
  await setKv(key, map);
}

export const markPrescriptionDeleted = (id: string) => markDeleted(KV_DELETED_RX, id);
export const markPatientDeleted = (id: string) => markDeleted(KV_DELETED_PT, id);

/** Reads every row of a table for this account (PostgREST pages at 1000). */
async function readAll<T>(session: OwnerSession, table: string, columns: string): Promise<T[]> {
  const out: T[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const res = await restCall(
      session,
      table,
      `select=${columns}&user_id=eq.${session.user_id}&order=updated_at.asc&limit=${PAGE}&offset=${offset}`,
    );
    if (!res.ok) throw new Error(`Could not read ${table} (${res.status})`);
    const page = (await res.json()) as T[];
    out.push(...page);
    if (page.length < PAGE) return out;
  }
}

async function upsert<T>(session: OwnerSession, table: string, rows: T[]): Promise<void> {
  for (let i = 0; i < rows.length; i += PUSH_BATCH) {
    const res = await restCall(session, table, "on_conflict=user_id,client_id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(rows.slice(i, i + PUSH_BATCH)),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Could not save ${table} (${res.status}) ${body.slice(0, 200)}`);
    }
  }
}

// ---------------------------------------------------------------- prescriptions

type RemoteRx = Partial<Prescription> & {
  client_id: string;
  updated_at: string;
  deleted_at: string | null;
  client_payload?: Record<string, unknown> | null;
};

const RX_COLUMNS = [
  "client_id",
  "patient_name",
  "age",
  "sex",
  "mobile",
  "weight",
  "patient_id",
  "visit_date",
  "cc",
  "oe_notes",
  "bp",
  "pulse",
  "temp",
  "inv",
  "diagnosis",
  "drug_history",
  "medicines",
  "advice",
  "followup_days",
  "branding_snapshot",
  "created_at",
  "updated_at",
  "deleted_at",
  "client_payload",
].join(",");

function rxRecord(rx: Prescription): SyncRecord {
  return { client_id: rx.id, updated_at: rx.updated_at, deleted_at: null };
}

function rxToRemote(rx: Prescription, session: OwnerSession): Record<string, unknown> {
  return {
    user_id: session.user_id,
    client_id: rx.id,
    patient_name: rx.patient_name,
    age: rx.age,
    sex: rx.sex,
    mobile: rx.mobile,
    weight: rx.weight,
    patient_id: rx.patient_id ?? null,
    visit_date: rx.visit_date,
    cc: rx.cc,
    oe_notes: rx.oe_notes,
    bp: rx.bp,
    pulse: rx.pulse,
    temp: rx.temp,
    inv: rx.inv,
    diagnosis: rx.diagnosis ?? null,
    drug_history: rx.drug_history ?? null,
    medicines: rx.medicines,
    advice: rx.advice,
    followup_days: rx.followup_days,
    branding_snapshot: rx.branding_snapshot ?? null,
    created_at: rx.created_at,
    updated_at: rx.updated_at,
    deleted_at: null,
    client_payload: rx,
  };
}

/** Server row -> local row. The payload restores device-only fields; the
 *  individual columns win, so an edit made on the website is not lost. */
function rxFromRemote(row: RemoteRx, session: OwnerSession): Prescription {
  const base = (row.client_payload ?? {}) as Partial<Prescription>;
  const { client_payload: _payload, client_id, ...columns } = row;
  return {
    ...base,
    ...columns,
    id: client_id,
    user_id: session.user_id,
    medicines: (row.medicines ?? base.medicines ?? []) as Prescription["medicines"],
  } as Prescription;
}

async function syncPrescriptions(session: OwnerSession): Promise<TableStats> {
  const local = await db.prescriptions.toArray();
  const tombstones = await loadTombstones(KV_DELETED_RX);
  const remote = await readAll<RemoteRx>(session, "prescriptions", RX_COLUMNS);

  const plan = planSync<SyncRecord>(
    [...local.map(rxRecord), ...tombstonesAsRecords(tombstones)],
    remote.map((r) => ({
      client_id: r.client_id,
      updated_at: r.updated_at,
      deleted_at: r.deleted_at,
    })),
  );

  const localById = new Map(local.map((r) => [r.id, r]));
  const remoteIds = new Set(remote.map((r) => r.client_id));
  const pushRows: Record<string, unknown>[] = [];
  for (const rec of plan.push) {
    // A record created and deleted offline never reached the server: nothing to delete there.
    if (isDeleted(rec) && !remoteIds.has(rec.client_id)) continue;
    const rx = localById.get(rec.client_id);
    pushRows.push(
      rx
        ? rxToRemote(rx, session)
        : {
            user_id: session.user_id,
            client_id: rec.client_id,
            patient_name: "(deleted)",
            visit_date: new Date().toISOString().slice(0, 10),
            updated_at: rec.updated_at,
            deleted_at: rec.deleted_at,
          },
    );
  }
  if (pushRows.length) await upsert(session, "prescriptions", pushRows);

  const pulled = plan.pull;
  await db.transaction("rw", db.prescriptions, async () => {
    for (const rec of pulled) {
      if (isDeleted(rec)) {
        await db.prescriptions.delete(rec.client_id);
        delete tombstones[rec.client_id];
      } else {
        const row = remote.find((r) => r.client_id === rec.client_id);
        if (row) await db.prescriptions.put(rxFromRemote(row, session));
        delete tombstones[rec.client_id];
      }
    }
  });

  const kept = pruneTombstones(tombstonesAsRecords(tombstones));
  await setKv(
    KV_DELETED_RX,
    Object.fromEntries(kept.map((t) => [t.client_id, t.deleted_at ?? t.updated_at])),
  );
  return { pushed: pushRows.length, pulled: pulled.length };
}

// --------------------------------------------------------------------- patients

type RemotePatient = {
  client_id: string;
  name: string;
  age: string | null;
  sex: string | null;
  mobile: string | null;
  address: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

const PATIENT_COLUMNS = "client_id,name,age,sex,mobile,address,created_at,updated_at,deleted_at";

function patientRecord(p: Patient): SyncRecord {
  return { client_id: p.id, updated_at: p.updated_at, deleted_at: null };
}

function patientToRemote(p: Patient, session: OwnerSession): Record<string, unknown> {
  return {
    user_id: session.user_id,
    client_id: p.id,
    name: p.name,
    age: p.age == null ? null : String(p.age),
    sex: p.sex ?? null,
    mobile: p.mobile ?? null,
    address: p.address ?? null,
    created_at: p.created_at,
    updated_at: p.updated_at,
    deleted_at: null,
  };
}

function patientFromRemote(row: RemotePatient): Patient {
  const age = row.age == null || row.age === "" ? undefined : Number(row.age);
  return {
    id: row.client_id,
    name: row.name,
    age: Number.isFinite(age) ? (age as number) : undefined,
    sex: (row.sex as Patient["sex"]) ?? undefined,
    mobile: row.mobile ?? undefined,
    address: row.address ?? undefined,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

async function syncPatients(session: OwnerSession): Promise<TableStats> {
  const local = await db.patients.toArray();
  const tombstones = await loadTombstones(KV_DELETED_PT);
  const remote = await readAll<RemotePatient>(session, "patients", PATIENT_COLUMNS);

  const plan = planSync<SyncRecord>(
    [...local.map(patientRecord), ...tombstonesAsRecords(tombstones)],
    remote.map((r) => ({
      client_id: r.client_id,
      updated_at: r.updated_at,
      deleted_at: r.deleted_at,
    })),
  );

  const localById = new Map(local.map((p) => [p.id, p]));
  const remoteIds = new Set(remote.map((r) => r.client_id));
  const pushRows: Record<string, unknown>[] = [];
  for (const rec of plan.push) {
    if (isDeleted(rec) && !remoteIds.has(rec.client_id)) continue;
    const p = localById.get(rec.client_id);
    pushRows.push(
      p
        ? patientToRemote(p, session)
        : {
            user_id: session.user_id,
            client_id: rec.client_id,
            name: "(deleted)",
            updated_at: rec.updated_at,
            deleted_at: rec.deleted_at,
          },
    );
  }
  if (pushRows.length) await upsert(session, "patients", pushRows);

  const pulled = plan.pull;
  await db.transaction("rw", db.patients, async () => {
    for (const rec of pulled) {
      if (isDeleted(rec)) {
        await db.patients.delete(rec.client_id);
      } else {
        const row = remote.find((r) => r.client_id === rec.client_id);
        if (row) await db.patients.put(patientFromRemote(row));
      }
      delete tombstones[rec.client_id];
    }
  });

  const kept = pruneTombstones(tombstonesAsRecords(tombstones));
  await setKv(
    KV_DELETED_PT,
    Object.fromEntries(kept.map((t) => [t.client_id, t.deleted_at ?? t.updated_at])),
  );
  return { pushed: pushRows.length, pulled: pulled.length };
}

// ------------------------------------------------------------------------ profile

type RemoteProfile = Partial<DoctorProfile> & { user_id: string; updated_at: string };

/**
 * Pulls the owner's doctor profile (clinic logo, watermark, Bengali fields)
 * from the website. The website is the master of the profile: when its
 * `updated_at` is newer than the last pull we saw, the server row wins and the
 * merge keeps any local value the server row leaves blank — the same rule as
 * pullOwnerData at sign-in. One-way on purpose; nothing here pushes.
 */
async function syncProfile(session: OwnerSession): Promise<boolean> {
  const remote = (await readAll<RemoteProfile>(session, "doctor_profiles", "*"))[0];
  if (!remote) return false;
  const lastAt = await getKv<string>(KV_PROFILE_AT);
  if (lastAt && lastAt >= remote.updated_at) return false;
  const local = ((await getKv<Partial<DoctorProfile>>("doctor")) ?? {}) as DoctorProfile;
  const merged = mergeDoctorProfile(local, remote, session.user_id);
  await setKv("doctor", merged);
  await setKv(KV_PROFILE_AT, remote.updated_at);
  return true;
}

// ------------------------------------------------------------------------ entry

/** Syncs prescriptions and patients, and pulls the profile, for one signed-in session. */
export async function syncWithSession(session: OwnerSession): Promise<SyncStats> {
  const profilePulled = await syncProfile(session);
  return {
    prescriptions: await syncPrescriptions(session),
    patients: await syncPatients(session),
    profilePulled,
  };
}

/** Syncs prescriptions and patients. Returns null when the app is not signed in. */
export async function syncAll(): Promise<SyncStats | null> {
  if (!onlineConfigured()) return null;
  const session = await ensureFreshSession();
  if (!session) return null;
  return syncWithSession(session);
}

export function describeSync(stats: SyncStats): string {
  const parts: string[] = [];
  const rx = stats.prescriptions;
  const pt = stats.patients;
  if (rx.pushed + rx.pulled) parts.push(`${rx.pushed} up, ${rx.pulled} down prescriptions`);
  if (pt.pushed + pt.pulled) parts.push(`${pt.pushed} up, ${pt.pulled} down patients`);
  if (stats.profilePulled) parts.push("clinic profile updated");
  return parts.length ? `Synced ${parts.join("; ")}` : "Everything already in sync";
}
