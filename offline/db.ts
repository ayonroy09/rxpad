import Dexie, { type Table } from "dexie";
import type { DoctorProfile, Prescription } from "@/lib/rx-types";

class RxDb extends Dexie {
  prescriptions!: Table<Prescription, string>;
  kv!: Table<{ key: string; value: unknown }, string>;
  constructor() {
    super("rxpad-offline");
    this.version(1).stores({
      prescriptions: "id, patient_name, patient_id, mobile, created_at",
      kv: "key",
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
    version: 1,
    exported_at: new Date().toISOString(),
    doctor: await getKv("doctor"),
    prescriptions: await db.prescriptions.toArray(),
  });
}

export async function importBackup(text: string) {
  const data = JSON.parse(text);
  if (data?.app !== "rxpad") throw new Error("This is not an Rx Pad backup file.");
  if (data.prescriptions !== undefined && !Array.isArray(data.prescriptions))
    throw new Error("Invalid prescription list.");
  const rows = data.prescriptions ?? [];
  return db.transaction("rw", db.kv, db.prescriptions, async () => {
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
    return rows.length as number;
  });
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
