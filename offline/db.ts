import Dexie, { type Table } from "dexie";
import type { DoctorProfile, Prescription } from "@/lib/rx-types";
import { verifyDataPack, type DirectoryPackRow } from "@/lib/datapack";
import { matchesDirectoryRow } from "@/lib/clinic-apply";

export type Patient = {
  id: string; // Crockford base32 from generatePatientId
  name: string;
  age?: number;
  sex?: "male" | "female" | "other";
  mobile?: string;
  address?: string;
  created_at: string;
  updated_at: string;
};

export type Visit = {
  id: string;
  patient_id: string;
  prescription_id?: string;
  weight_kg?: number;
  blood_pressure?: string;
  notes?: string;
  visited_at: string;
};

export type DirectoryEntry = DirectoryPackRow & { id: string; imported_at: string };

class RxDb extends Dexie {
  prescriptions!: Table<Prescription, string>;
  patients!: Table<Patient, string>;
  visits!: Table<Visit, string>;
  directory!: Table<DirectoryEntry, string>;
  kv!: Table<{ key: string; value: unknown }, string>;
  constructor() {
    super("rxpad-offline");
    this.version(1).stores({
      prescriptions: "id, patient_name, patient_id, mobile, created_at",
      kv: "key",
    });
    this.version(2).stores({
      patients: "id, name, mobile, updated_at",
      visits: "id, patient_id, visited_at, prescription_id",
      directory: "id, kind, name, specialty",
    });
  }
}
export const db = new RxDb();

export async function getKv<T>(key: string): Promise<T | undefined> {
  return (await db.kv.get(key))?.value as T | undefined;
}
export async function setKv(key: string, value: unknown) {
  await db.kv.put({ key, value });
}

export const emptyDoctor = (): DoctorProfile => ({
  user_id: "local",
  practice_mode: "clinic",
  pad_design: "classic",
  doctor_description_en: "",
  doctor_description_bn: "",
  show_generic_manufacturer: true,
  bn_font: "solaiman-lipi",
  en_font: "georgia",
  name_en: "",
  name_bn: "",
  degrees_en: "",
  degrees_bn: "",
  specialty_en: "",
  specialty_bn: "",
  hospital_en: "",
  hospital_bn: "",
  bmdc_no: "",
  chamber_name_bn: "",
  chamber_address_bn: "",
  clinic_name_en: "",
  clinic_address_en: "",
  clinic_email: "",
  clinic_website: "",
  appointment_phone: "",
  footer_note_bn: "",
  chamber_mobile: "",
  visit_time_bn: "",
  off_day_bn: "",
  followup_text_bn: "দিন পর ব্যবস্থাপত্র সহ দেখা করবেন",
  clinic_tagline_en: "",
  clinic_tagline_bn: "",
  show_doctor_in_footer: false,
  watermark: "none",
  watermark_url: null,
  chamber2_name_bn: "",
  chamber2_address_bn: "",
  chamber2_mobile: "",
  chamber2_visit_time_bn: "",
  logo_url: null,
  brand_color: "#315E7A",
});

export async function loadDoctor() {
  return { ...emptyDoctor(), ...((await getKv<DoctorProfile>("doctor")) ?? {}) };
}

export async function exportBackup() {
  return JSON.stringify({
    app: "rxpad",
    version: 2,
    exported_at: new Date().toISOString(),
    doctor: await getKv("doctor"),
    prescriptions: await db.prescriptions.toArray(),
    patients: await db.patients.toArray(),
    visits: await db.visits.toArray(),
  });
}

export async function importBackup(text: string) {
  const data = JSON.parse(text);
  if (data?.app !== "rxpad") throw new Error("This is not an Rx Pad backup file.");
  if (data.prescriptions !== undefined && !Array.isArray(data.prescriptions))
    throw new Error("Invalid prescription list.");
  const rows = data.prescriptions ?? [];
  const patients = (data.patients ?? []) as Patient[];
  const visits = (data.visits ?? []) as Visit[];
  for (const p of patients) {
    if (!p || typeof p.id !== "string" || typeof p.name !== "string" || !p.name.trim())
      throw new Error("Invalid patient record in backup.");
  }
  for (const v of visits) {
    if (!v || typeof v.id !== "string" || typeof v.patient_id !== "string")
      throw new Error("Invalid visit record in backup.");
  }
  return db.transaction("rw", db.kv, db.prescriptions, db.patients, db.visits, async () => {
    for (const row of rows) {
      if (
        !row ||
        typeof row.id !== "string" ||
        !row.id.trim() ||
        typeof row.patient_name !== "string" ||
        !row.patient_name.trim() ||
        !Array.isArray(row.medicines)
      ) {
        throw new Error("Invalid prescription record in backup.");
      }
    }
    if (data.doctor) await setKv("doctor", data.doctor);
    if (rows.length) await db.prescriptions.bulkPut(rows);
    if (patients.length) await db.patients.bulkPut(patients);
    if (visits.length) await db.visits.bulkPut(visits);
    return rows.length as number;
  });
}

// ---- Data packs: publisher-signed medicine/directory updates ----
export async function importDirectoryPack(signed: unknown, publicKeyB32: string) {
  const r = verifyDataPack(signed, publicKeyB32);
  if (!r.ok) throw new Error(r.error);
  const pack = r.pack;
  if (pack.kind !== "directory") throw new Error("Expected a directory pack.");
  const now = new Date().toISOString();
  const rows: DirectoryEntry[] = (pack.rows as DirectoryPackRow[]).map((row, i) => ({
    ...row,
    id: `${pack.version}-${i}`,
    imported_at: now,
  }));
  await db.transaction("rw", db.directory, async () => {
    await db.directory.clear();
    await db.directory.bulkPut(rows);
  });
  await setKv("directory_pack_version", pack.version);
  return rows.length;
}

// ---- Bundled directory: ships inside the app, loads itself on first run ----
export async function loadBundledDirectory(): Promise<number> {
  const res = await fetch("./directory.json");
  if (!res.ok) throw new Error("Could not load the bundled clinic directory.");
  const pack = (await res.json()) as {
    kind?: string;
    version: number;
    rows: DirectoryPackRow[];
  };
  if (pack.kind !== "directory" || !Array.isArray(pack.rows))
    throw new Error("The bundled clinic directory is unreadable.");
  const imported = (await getKv<number>("directory_pack_version")) ?? 0;
  if (imported > pack.version) return db.directory.count();
  const seen = (await getKv<number>("bundled_directory_version")) ?? 0;
  if (seen >= pack.version) return db.directory.count();
  const now = new Date().toISOString();
  const rows: DirectoryEntry[] = pack.rows.map((row, i) => ({
    ...row,
    id: `bundled-${pack.version}-${i}`,
    imported_at: now,
  }));
  await db.transaction("rw", db.directory, async () => {
    await db.directory.clear();
    await db.directory.bulkPut(rows);
  });
  await setKv("bundled_directory_version", pack.version);
  return rows.length;
}

export async function searchDirectory(term: string, limit = 20): Promise<DirectoryEntry[]> {
  if (!term.trim()) return [];
  const all = await db.directory.toArray();
  return all.filter((d) => matchesDirectoryRow(d, term)).slice(0, limit);
}

// ---- Medicines: bundled list, searched in memory ----
export type OfflineMedicine = {
  brand: string;
  generic: string;
  strength: string;
  form: string;
  maker: string;
  _b: string;
  _g: string;
  _m: string;
};
let medicines: OfflineMedicine[] | null = null;
let loadingPromise: Promise<OfflineMedicine[]> | null = null;
export function loadMedicines(): Promise<OfflineMedicine[]> {
  if (medicines) return Promise.resolve(medicines);
  if (!loadingPromise) {
    loadingPromise = (async () => {
      const res = await fetch("./medicines.json");
      if (!res.ok) throw new Error("Could not load medicines.");
      const rows = (await res.json()) as string[][];
      medicines = rows.map(([brand = "", generic = "", strength = "", form = "", maker = ""]) => ({
        brand,
        generic,
        strength,
        form,
        maker,
        _b: brand.toLowerCase(),
        _g: generic.toLowerCase(),
        _m: maker.toLowerCase(),
      }));
      return medicines;
    })().catch((error) => {
      loadingPromise = null;
      throw error;
    });
  }
  return loadingPromise;
}
export function searchMedicineList(list: OfflineMedicine[], term: string, limit = 15) {
  const t = term.trim().toLowerCase();
  if (t.length < 2) return [];
  const brand: OfflineMedicine[] = [],
    other: OfflineMedicine[] = [],
    fallback: OfflineMedicine[] = [];
  for (const m of list) {
    if (m._b.startsWith(t)) brand.push(m);
    else if (m._g.startsWith(t) || m._m.startsWith(t)) {
      if (other.length < limit) other.push(m);
    } else if (fallback.length < limit && (m._b.includes(t) || m._g.includes(t))) fallback.push(m);
    if (brand.length >= limit) break;
  }
  return [...brand, ...other, ...fallback].slice(0, limit);
}
