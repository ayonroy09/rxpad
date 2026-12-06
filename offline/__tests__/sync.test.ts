import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import "./fake-idb-setup";

// online.ts snapshots its config when it loads, so set the test env first.
(globalThis as unknown as { __rxpadTestEnv?: Record<string, string> }).__rxpadTestEnv = {
  VITE_SUPABASE_URL: "https://test.supabase.co",
  VITE_SUPABASE_PUBLISHABLE_KEY: "test-key",
};

type Row = Record<string, unknown> & { id: string; user_id: string; client_id: string };

/** In-memory PostgREST: enough of it to exercise offline/sync.ts end to end. */
const server = { prescriptions: [] as Row[], patients: [] as Row[], doctor_profiles: [] as Row[] };

const globalFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
  const url = new URL(String(input));
  const table = url.pathname.split("/").pop() as "prescriptions" | "patients" | "doctor_profiles";
  const rows = server[table] ?? [];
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
      const existing = rows.find((r) => r.user_id === row.user_id && r.client_id === row.client_id);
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
  server.doctor_profiles.length = 0;
  await db.prescriptions.clear();
  await db.patients.clear();
  await setKv("sync.deleted.prescriptions", {});
  await setKv("sync.deleted.patients", {});
  await setKv("sync.profile.updated_at", undefined as unknown as string);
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

  test("sync pulls the server profile — logo, watermark and Bengali fields reach the app", async () => {
    await reset();
    await setKv("doctor", { user_id: session.user_id, name_en: "Local Name" } as Record<
      string,
      unknown
    >);
    server.doctor_profiles.push({
      user_id: session.user_id,
      name_en: "Dr Server Name",
      name_bn: "ডা. সার্ভার",
      logo_url: "/branding/clinic-logo.png",
      watermark: "custom",
      watermark_url: "/branding/clinic-watermark.png",
      updated_at: "2026-11-28T10:00:00.000Z",
    });

    const stats = await syncWithSession(session);
    expect(stats.profilePulled).toBe(true);
    const profile = await getKv("doctor");
    expect(profile.name_en).toBe("Dr Server Name");
    expect(profile.name_bn).toBe("ডা. সার্ভার");
    expect(profile.logo_url).toBe("/branding/clinic-logo.png");
    expect(profile.watermark_url).toBe("/branding/clinic-watermark.png");

    // Second sync with no newer server row must not re-pull.
    const again = await syncWithSession(session);
    expect(again.profilePulled).toBe(false);
  });

  test("a blank server field keeps the local profile value", async () => {
    await reset();
    await setKv("doctor", { user_id: session.user_id, name_bn: "স্থানীয় নাম" } as Record<
      string,
      unknown
    >);
    server.doctor_profiles.push({
      user_id: session.user_id,
      name_en: "Dr Server Only",
      updated_at: "2026-11-28T11:00:00.000Z",
    });

    await syncWithSession(session);
    const profile = await getKv("doctor");
    expect(profile.name_en).toBe("Dr Server Only");
    expect(profile.name_bn).toBe("স্থানীয় নাম");
  });
});

describe("clinic artwork fallback", () => {
  test("a profile logo that has no URL uses the bundled clinic logo", async () => {
    const { brandSrc, DEFAULT_CLINIC_LOGO, DEFAULT_CLINIC_WATERMARK } =
      await import("../../src/lib/branding-assets");
    expect(brandSrc(null, false, DEFAULT_CLINIC_LOGO)).toBe(DEFAULT_CLINIC_LOGO);
    expect(brandSrc("", false, DEFAULT_CLINIC_LOGO)).toBe(DEFAULT_CLINIC_LOGO);
    expect(brandSrc(undefined, false, DEFAULT_CLINIC_WATERMARK)).toBe(DEFAULT_CLINIC_WATERMARK);
  });

  test("a server-hosted logo is used until it fails to load, then the bundled copy", async () => {
    const { brandSrc, DEFAULT_CLINIC_LOGO } = await import("../../src/lib/branding-assets");
    const remote =
      "https://p.supabase.co/storage/v1/object/public/profile-assets/u/clinic-logo.png";
    expect(brandSrc(remote, false, DEFAULT_CLINIC_LOGO)).toBe(remote);
    expect(brandSrc(remote, true, DEFAULT_CLINIC_LOGO)).toBe(DEFAULT_CLINIC_LOGO);
  });

  test("the bundled artwork ships with the app", async () => {
    const { DEFAULT_CLINIC_LOGO, DEFAULT_CLINIC_WATERMARK } =
      await import("../../src/lib/branding-assets");
    expect(DEFAULT_CLINIC_LOGO.length).toBeGreaterThan(0);
    expect(DEFAULT_CLINIC_WATERMARK.length).toBeGreaterThan(0);
  });
});

describe("clinic artwork resolution", () => {
  test("a dead stored URL resolves to the server copy instead of a broken image", async () => {
    const { clinicArtwork, SERVER_CLINIC_LOGO, SERVER_CLINIC_WATERMARK } =
      await import("../../src/lib/branding-assets");
    // Nothing uploaded yet: the clinic mark comes from the website.
    expect(clinicArtwork(null, "logo")).toBe(SERVER_CLINIC_LOGO);
    expect(clinicArtwork("", "watermark")).toBe(SERVER_CLINIC_WATERMARK);

    // A signed URL from the retired project expired.
    const expired =
      "https://ayadimeuqxbaxbgkuqgc.supabase.co/storage/v1/object/sign/profile-assets/213dfe5d/logo.png?token=abc";
    expect(clinicArtwork(expired, "logo")).toBe(SERVER_CLINIC_LOGO);

    // A public path that lost its per-user folder is a 404 in the bucket.
    const folderless =
      "https://thqwipkpcblhwhaimxcd.supabase.co/storage/v1/object/public/profile-assets/clinic-logo.png";
    expect(clinicArtwork(folderless, "logo")).toBe(SERVER_CLINIC_LOGO);
    const folderlessWatermark =
      "https://thqwipkpcblhwhaimxcd.supabase.co/storage/v1/object/public/profile-assets/clinic-watermark.png";
    expect(clinicArtwork(folderlessWatermark, "watermark")).toBe(SERVER_CLINIC_WATERMARK);
  });

  test("artwork the doctor uploaded elsewhere is used as it was set", async () => {
    const { clinicArtwork } = await import("../../src/lib/branding-assets");
    const own = "https://clinic.example.org/mark.png";
    expect(clinicArtwork(own, "logo")).toBe(own);
  });
});

// The Windows menu bar sends ids over the `rx-menu` event. An id the app has no
// action for is a dead menu item that wrongly says "Open a prescription first."
describe("Windows menu", () => {
  test("every id the Rust menu sends has an action in the app", async () => {
    const { MENU_ACTIONS } = await import("../menu-actions");
    const source = readFileSync(
      fileURLToPath(new URL("../../windows-shell/src-tauri/src/menu.rs", import.meta.url)),
      "utf8",
    );
    const ids = [...source.matchAll(/with_id\("([a-z0-9-]+)"/g)]
      .map((match) => match[1])
      .filter((id) => !id.startsWith("site-") && id !== "about" && id !== "data-folder");
    expect(ids).toContain("new");
    expect(ids).toContain("print");
    const unhandled = ids.filter((id) => !MENU_ACTIONS[id]);
    expect(unhandled).toEqual([]);
  });
});
