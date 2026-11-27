/**
 * Applying a bundled clinic/hospital row to the doctor profile.
 *
 * The offline pack is English-only. Machine transliteration of a facility name
 * produces nonsense ("Niramoy General Hospital" -> "নিরামোয গেনেরাল
 * হাসপাতাল"), so Bangla is only written when every word of the name is a
 * known facility or place word below; otherwise the field is left exactly as
 * the doctor typed it. English is always filled.
 */

import type { DoctorProfile } from "./rx-types";

export type DirectoryRowLike = {
  name: string;
  specialty?: string;
  address?: string;
  phone?: string;
};

export type ClinicFields = Pick<
  DoctorProfile,
  | "clinic_name_en"
  | "chamber_name_bn"
  | "clinic_address_en"
  | "chamber_address_bn"
  | "chamber_mobile"
  | "appointment_phone"
>;

const clean = (value: string | null | undefined) => (value ?? "").trim();

/** Words that carry no meaning in a facility name. */
const DROP = new Set(["and", "of", "the", "s", "o", "al", "&", "-"]);

/** Facility and place words in their accepted Bangla spelling. */
const BN: Record<string, string> = {
  hospital: "হাসপাতাল",
  clinic: "ক্লিনিক",
  center: "সেন্টার",
  centre: "সেন্টার",
  complex: "কমপ্লেক্স",
  health: "হেলথ",
  care: "কেয়ার",
  diagnostic: "ডায়াগনস্টিক",
  diagnostics: "ডায়াগনস্টিক",
  diagonestics: "ডায়াগনস্টিক",
  diagonestic: "ডায়াগনস্টিক",
  dental: "ডেন্টাল",
  medical: "মেডিকেল",
  general: "জেনারেল",
  community: "কমিউনিটি",
  college: "কলেজ",
  upazila: "উপজেলা",
  union: "ইউনিয়ন",
  city: "সিটি",
  family: "ফ্যামিলি",
  private: "প্রাইভেট",
  pvt: "প্রাইভেট",
  specialized: "স্পেশালাইজড",
  eye: "আই",
  lab: "ল্যাব",
  road: "রোড",
  rd: "রোড",
  doctor: "ডাক্তার",
  dr: "ডা:",
  ltd: "লি:",
  bangladesh: "বাংলাদেশ",
  dhaka: "ঢাকা",
  chattogram: "চট্টগ্রাম",
  chittagong: "চট্টগ্রাম",
  natore: "নাটোর",
  mirpur: "মিরপুর",
  uttara: "উত্তরা",
  dhanmondi: "ধানমন্ডি",
  gulshan: "গুলশান",
  banani: "বনানী",
  mohammadpur: "মোহাম্মদপুর",
  savar: "সাভার",
  gazipur: "গাজীপুর",
  narayanganj: "নারায়ণগঞ্জ",
  sylhet: "সিলেট",
  rajshahi: "রাজশাহী",
  khulna: "খুলনা",
  barishal: "বরিশাল",
  rangpur: "রংপুর",
  mymensingh: "ময়মনসিংহ",
  cumilla: "কুমিল্লা",
  comilla: "কুমিল্লা",
};

/**
 * Bangla for a facility name, or null when a word is unknown. Never invents a
 * spelling: a half-translated name is worse than no name.
 */
export function banglaFacilityName(name: string): string | null {
  const words = clean(name)
    .toLowerCase()
    .replace(/[.,()]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return null;
  const out: string[] = [];
  for (const word of words) {
    if (DROP.has(word)) continue;
    if (/^\d+$/.test(word)) {
      out.push(word);
      continue;
    }
    const bn = BN[word];
    if (!bn) return null;
    out.push(bn);
  }
  return out.length ? out.join(" ") : null;
}

/**
 * Every word of the query must appear in the name, specialty or address, in
 * any order, so "niramoy hospital" still finds "Niramoy Clinic Hospital".
 */
export function matchesDirectoryRow(row: DirectoryRowLike, term: string, maxWords = 6): boolean {
  const words = term.toLowerCase().split(/\s+/).filter(Boolean).slice(0, maxWords);
  if (!words.length) return false;
  const haystack = [row.name, row.specialty, row.address].map(clean).join(" ").toLowerCase();
  return words.every((word) => haystack.includes(word));
}

export function clinicFieldsFromDirectory(
  current: DoctorProfile,
  row: DirectoryRowLike,
): { fields: ClinicFields; banglaName: boolean } {
  const name = clean(row.name);
  const address = clean(row.address);
  const phone = clean(row.phone);
  const bn = name ? banglaFacilityName(name) : null;
  return {
    banglaName: bn !== null,
    fields: {
      clinic_name_en: name || current.clinic_name_en,
      chamber_name_bn: bn ?? current.chamber_name_bn,
      clinic_address_en: address || current.clinic_address_en,
      chamber_address_bn: current.chamber_address_bn,
      chamber_mobile: phone || current.chamber_mobile,
      appointment_phone: phone || current.appointment_phone,
    },
  };
}
