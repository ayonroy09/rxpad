import { transliterate } from "../../src/lib/bengali-translit";

export interface ClinicProfile {
  name: string;
  nameBn?: string;
  address?: string;
  addressBn?: string;
  phone?: string;
  email?: string;
  website?: string;
  taglineBn?: string;
  /** Footer letterhead: appointment / serial phone. */
  appointmentPhone?: string;
  /** Footer letterhead: visit hours, e.g. "বিকাল ৫টা - রাত ৯টা". */
  visitTimeBn?: string;
  /** Footer letterhead: weekly off day, e.g. "শুক্রবার". */
  offDayBn?: string;
  /** Footer letterhead note (e.g. "সিরিয়ালের জন্য যোগাযোগ করুন"). */
  footerNoteBn?: string;
  /** Brand colour for the header band and visit-time strip (any CSS colour). */
  brandColor?: string;
  logoDataUrl?: string;
  logoProcessed?: string;
}

export interface DoctorProfile {
  id: string;
  name: string;
  nameBn?: string;
  degrees?: string;
  degreesBn?: string;
  designation?: string;
  designationBn?: string;
  bmdc?: string;
  specialty?: string;
  specialtyBn?: string;
  hospitalEn?: string;
  hospitalBn?: string;
}

/** Form state for the add-doctor form; manual-edit flags keep autofill from overwriting. */
export type DoctorDraft = Partial<DoctorProfile> & {
  nameBnManuallySet?: boolean;
  degreesBnManuallySet?: boolean;
};

export interface RxItem {
  brand: string;
  generic: string;
  strength: string;
  form: string;
  maker: string;
  dose: string;
  timing: "before" | "after" | "middle";
  durationDays: number;
}

export interface PatientInfo {
  name: string;
  age: string;
  weight: string;
  mobile: string;
  date: string;
}

export interface ClinicalInfo {
  cc: string;
  oe: string;
  dx: string;
  dh: string;
  inv: string;
  adviceBn: string;
  followUp: string;
}

const KEY = "rx2.profile";

interface StoredProfile {
  clinic?: ClinicProfile;
  doctors?: DoctorProfile[];
  activeDoctorId?: string;
}

function read(): StoredProfile {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as StoredProfile;
  } catch {
    /* storage unavailable */
  }
  return {};
}

function write(profile: StoredProfile) {
  try {
    localStorage.setItem(KEY, JSON.stringify(profile));
  } catch {
    /* storage unavailable */
  }
}

export function loadClinic(): ClinicProfile | undefined {
  return read().clinic;
}

export function saveClinic(clinic: ClinicProfile) {
  const p = read();
  p.clinic = clinic;
  write(p);
}

export function loadDoctors(): DoctorProfile[] {
  return read().doctors ?? [];
}

export function saveDoctor(doctor: DoctorProfile) {
  const p = read();
  const doctors = p.doctors ?? [];
  const i = doctors.findIndex((d) => d.id === doctor.id);
  if (i >= 0) doctors[i] = doctor;
  else doctors.push(doctor);
  p.doctors = doctors;
  write(p);
}

export function loadActiveDoctorId(): string | undefined {
  return read().activeDoctorId;
}

export function saveActiveDoctorId(id?: string) {
  const p = read();
  p.activeDoctorId = id;
  write(p);
}

export function newDoctorId(): string {
  return `doc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export interface SavedPrescription {
  id: string;
  savedAt: string;
  clinic: ClinicProfile;
  doctor: DoctorProfile;
  patient: PatientInfo;
  clinical: ClinicalInfo;
  rx: RxItem[];
}

const RX_KEY = "rx2.prescriptions";

export function loadPrescriptions(): SavedPrescription[] {
  try {
    const raw = localStorage.getItem(RX_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as SavedPrescription[]) : [];
  } catch {
    return [];
  }
}

export function savePrescription(rx: Omit<SavedPrescription, "id" | "savedAt">): SavedPrescription {
  const saved: SavedPrescription = {
    ...rx,
    id: `rx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    savedAt: new Date().toISOString(),
  };
  const all = loadPrescriptions();
  all.unshift(saved);
  try {
    localStorage.setItem(RX_KEY, JSON.stringify(all.slice(0, 500)));
  } catch {
    /* storage full */
  }
  return saved;
}

export function deletePrescription(id: string) {
  localStorage.setItem(RX_KEY, JSON.stringify(loadPrescriptions().filter((p) => p.id !== id)));
}

/** Distinct patient names from saved prescriptions, for autocomplete. */
export function knownPatients(): string[] {
  const seen = new Set<string>();
  for (const p of loadPrescriptions()) {
    const name = p.patient?.name?.trim();
    if (name) seen.add(name);
  }
  return [...seen].sort((a, b) => a.localeCompare(b));
}

/** Score doctor records against a query for autocomplete. */
export function searchDoctors(doctors: DoctorProfile[], query: string, limit = 8): DoctorProfile[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  const out: { doctor: DoctorProfile; score: number }[] = [];
  for (const doctor of doctors) {
    const haystack = [doctor.name, doctor.nameBn ?? "", doctor.degrees ?? "", doctor.bmdc ?? "", doctor.specialty ?? ""]
      .join(" · ")
      .toLowerCase();
    if (tokens.every((tok) => haystack.includes(tok))) {
      out.push({ doctor, score: doctor.name.toLowerCase().startsWith(tokens[0]) ? 0 : 1 });
    }
  }
  return out.sort((a, b) => a.score - b.score).slice(0, limit).map((s) => s.doctor);
}

/** Bangla autofill for a doctor name typed in Latin letters. */
export function autofillBanglaName(latin: string): string {
  return transliterate(latin);
}

/**
 * Remove a flat/white background from a logo image and return a transparent PNG.
 * Works on flat, near-white or near-black backgrounds; busy photo backgrounds
 * are rejected (throws) so the caller can say so.
 */
export function removeLogoBackground(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const size = 512;
      const scale = Math.min(size / img.width, size / img.height, 1);
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("canvas unavailable"));
      ctx.drawImage(img, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h);

      // Sample the four corners; the background is the corner colour.
      const corners = [0, (w - 1) * 4, (h - 1) * w * 4, ((h - 1) * w + w - 1) * 4].map((i) => [
        data.data[i],
        data.data[i + 1],
        data.data[i + 2],
      ]);
      const bg = corners[0];

      // If corners differ too much the background is a photo, not flat.
      const spread = Math.max(
        ...corners.flatMap((c) =>
          corners.map((o) => Math.abs(c[0] - o[0]) + Math.abs(c[1] - o[1]) + Math.abs(c[2] - o[2])),
        ),
      );
      if (spread > 90) return reject(new Error("busy-background"));

      let cleared = 0;
      const total = w * h;
      for (let i = 0; i < total; i++) {
        const j = i * 4;
        const dist =
          Math.abs(data.data[j] - bg[0]) + Math.abs(data.data[j + 1] - bg[1]) + Math.abs(data.data[j + 2] - bg[2]);
        if (dist < 60) {
          data.data[j + 3] = 0;
          cleared++;
        }
      }
      // Reject when almost nothing was removed (photo, not a flat logo).
      if (cleared < total * 0.02) return reject(new Error("no-flat-background"));
      ctx.putImageData(data, 0, 0);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("decode-failed"));
    };
    img.src = url;
  });
}

export interface OnlinePlace {
  name: string;
  address?: string;
  source: "osm";
}

/**
 * Key-free online lookup for facilities not in the bundled directory,
 * via OpenStreetMap Nominatim. Throws when offline or rate-limited.
 */
export async function lookupFacilityOnline(query: string): Promise<OnlinePlace[]> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=bd&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`nominatim ${res.status}`);
  const rows = (await res.json()) as { display_name: string; name?: string }[];
  return rows
    .filter((r): r is { display_name: string; name: string } => Boolean(r.name))
    .map((r) => ({
      name: r.name,
      address: r.display_name.split(",").slice(1).join(",").trim() || undefined,
      source: "osm" as const,
    }));
}
