/**
 * Applying a bundled clinic/hospital row to the doctor profile.
 *
 * The offline app ships an English-only directory, so the Bangla side of a
 * picked clinic is transliterated rather than copied from the English text —
 * the same rule the pad's "Auto-fill from English" buttons use. Kept pure so
 * the matching and the fill can be regression-tested without a browser.
 */
import type { DoctorProfile } from "./rx-types";
import { transliterate } from "./bengali-translit";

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

export function clinicFieldsFromDirectory(current: DoctorProfile, row: DirectoryRowLike): ClinicFields {
  const name = clean(row.name);
  const address = clean(row.address);
  const phone = clean(row.phone);
  return {
    clinic_name_en: name || current.clinic_name_en,
    chamber_name_bn: name ? transliterate(name) : current.chamber_name_bn,
    clinic_address_en: address || current.clinic_address_en,
    chamber_address_bn: address ? transliterate(address) : current.chamber_address_bn,
    chamber_mobile: phone || current.chamber_mobile,
    appointment_phone: phone || current.appointment_phone,
  };
}
