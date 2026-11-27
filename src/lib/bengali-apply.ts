import type { DoctorProfile, ProviderDirectoryItem } from "./rx-types";

export type BengaliDoctorFields = Pick<
  DoctorProfile,
  | "name_bn"
  | "degrees_bn"
  | "specialty_bn"
  | "hospital_bn"
  | "chamber_name_bn"
  | "chamber_address_bn"
  | "visit_time_bn"
>;

const pick = (...values: (string | null | undefined)[]) =>
  values.map((value) => (value ?? "").trim()).find(Boolean) ?? "";

/**
 * Bengali side of a doctor just applied from the directory.
 *
 * Only Bangla the directory actually holds is used. Machine transliteration
 * produced nonsense ("ইনতেরভেনতিোনাল পাইন" for "Interventional Pain"), so it is
 * never written: a field with no directory Bangla is cleared for the identity
 * fields, because keeping the previous doctor's Bangla would describe someone
 * else. Chamber details belong to the clinic, so they stay.
 */
export function bengaliFieldsForDoctor(
  current: DoctorProfile,
  profile: ProviderDirectoryItem,
): BengaliDoctorFields {
  return {
    name_bn: pick(profile.display_name_bn),
    degrees_bn: pick(profile.qualifications_bn),
    specialty_bn: pick(profile.specialty_bn),
    hospital_bn: pick(profile.hospital_bn),
    chamber_name_bn: pick(current.chamber_name_bn),
    chamber_address_bn: pick(profile.address_bn, current.chamber_address_bn),
    visit_time_bn: pick(current.visit_time_bn),
  };
}
