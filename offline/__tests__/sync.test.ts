import { describe, expect, test } from "bun:test";
import "./fake-idb-setup";

// online.ts snapshots its config when it loads, so set the test env first.
(globalThis as unknown as { __rxpadTestEnv?: Record<string, string> }).__rxpadTestEnv = {
  VITE_SUPABASE_URL: "https://test.supabase.co",
  VITE_SUPABASE_PUBLISHABLE_KEY: "test-key",
};

type Row = Record<string, unknown> & { id: string; user_id: string; client_id: string };

/** In-memory PostgREST: enough of it to exercise offline/sync.ts end to end. */
const server = { prescriptions: [] as Row[], patients: [] as Row[] };

const globalFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
  const url = new URL(String(input));
  const table = url.pathname.split("/").pop() as "prescriptions" | "patients";
  const rows = server[table];
  const prefer = String((init.headers as Record<string, string>)?.Prefer ?? "");

  if (!init.method || init.method === "GET") {
    const uid = url.searchParams.get("user_id")?.replace("eq.", "");
    const limit = Number(url.searchParams.get("limit") ?? 500);
    const offset = Number(url.searchParams.get("offset") ?? 0);
    const mine = rows.filter((r) => r.user_id === uid);
    return Response.json(mine.slice(offset, offset + limit));
  }

  if (init.method === "POST" && prefer.includes("merge-duplicates")) {
    const body = JSON.parse(String(init.body)) as Row[];
    for (const row of body) {
      const existing = rows.find(
        (r) => r.user_id === row.user_id && r.client_id === row.client_id,
      );
      if (existing) Object.assign(existing, row);
      else rows.push({ id: `srv-${rows.length + 1}`, ...row });
    }
    return new Response(null, { status: 201 });
  }
  return new Response("unsupported", { status: 400 });
}) as typeof fetch;

const { db, setKv, getKv } = await import("../db");
const { syncWithSession, markPrescriptionDeleted } = await import("../sync");

const session = {
  access_token: "token",
  refresh_token: "refresh",
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user_id: "user-1",
  email: "doctor@rx.local",
};

const rx = (id: string, patient_name: string, updated_at: string) => ({
  id,
  user_id: session.user_id,
  patient_name,
  age: "40",
  sex: "male" as const,
  mobile: null,
  weight: null,
  visit_date: "2026-11-27",
  cc: null,
  oe_notes: null,
  bp: null,
  pulse: null,
  temp: null,
  inv: null,
  diagnosis: null,
  drug_history: null,
  medicines: [],
  advice: null,
  followup_days: null,
  created_at: updated_at,
  updated_at,
});

const reset = async () => {
  server.prescriptions.length = 0;
  server.patients.length = 0;
  await db.prescriptions.clear();
  await db.patients.clear();
  await setKv("sync.deleted.prescriptions", {});
  await setKv("sync.deleted.patients", {});
};

describe("offline sync", () => {
  test("pushes a local prescription and pulls a website prescription", async () => {
    await reset();
    await db.prescriptions.put(rx("dev-1", "Rahim", "2026-11-27T09:00:00.000Z"));
    server.prescriptions.push({
      id: "srv-uuid",
      user_id: session.user_id,
      client_id: "srv-uuid",
      patient_name: "Karim",
      visit_date: "2026-11-27",
      medicines: [],
      created_at: "2026-11-27T09:00:00.000Z",
      updated_at: "2026-11-27T09:00:00.000Z",
      deleted_at: null,
    });

    const stats = await syncWithSession(session);
    expect(stats.prescriptions).toEqual({ pushed: 1, pulled: 1 });
    expect(server.prescriptions.map((r) => r.client_id).sort()).toEqual(["dev-1", "srv-uuid"]);
    const local = await db.prescriptions.toArray();
    expect(local.map((r) => r.patient_name).sort()).toEqual(["Karim", "Rahim"]);
  });

  test("a pulled tombstone deletes the local copy", async () => {
    await reset();
    await db.prescriptions.put(rx("dev-2", "Old", "2026-11-27T09:00:00.000Z"));
    server.prescriptions.push({
      id: "srv-2",
      user_id: session.user_id,
      client_id: "dev-2",
      patient_name: "Old",
      updated_at: "2026-11-27T09:00:00.000Z",
      deleted_at: "2026-11-27T11:00:00.000Z",
    });

    const stats = await syncWithSession(session);
    expect(stats.prescriptions.pulled).toBe(1);
    expect(await db.prescriptions.get("dev-2")).toBeUndefined();
  });

  test("a local delete travels up as a tombstone", async () => {
    await reset();
    server.prescriptions.push({
      id: "srv-3",
      user_id: session.user_id,
      client_id: "dev-3",
      patient_name: "Nadia",
      updated_at: "2026-11-27T09:00:00.000Z",
      deleted_at: null,
    });
    await syncWithSession(session); // pulls it down first
    await db.prescriptions.delete("dev-3");
    await markPrescriptionDeleted("dev-3");

    const stats = await syncWithSession(session);
    expect(stats.prescriptions.pushed).toBe(1);
    const onServer = server.prescriptions.find((r) => r.client_id === "dev-3");
    expect(onServer?.deleted_at).toBeTruthy();
    expect(await db.prescriptions.get("dev-3")).toBeUndefined();
  });

  test("the newer edit wins across a round trip", async () => {
    await reset();
    await db.prescriptions.put(rx("dev-4", "Older name", "2026-11-27T09:00:00.000Z"));
    server.prescriptions.push({
      id: "srv-4",
      user_id: session.user_id,
      client_id: "dev-4",
      patient_name: "Newer name",
      updated_at: "2026-11-27T10:00:00.000Z",
      deleted_at: null,
    });

    await syncWithSession(session);
    const local = await db.prescriptions.get("dev-4");
    expect(local?.patient_name).toBe("Newer name");
    const tomb = await getKv("sync.deleted.prescriptions");
    expect(tomb).toEqual({});
  });
});
