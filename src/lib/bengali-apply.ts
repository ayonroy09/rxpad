import type { DoctorProfile, ProviderDirectoryItem } from "./rx-types";

export type BengaliValues = {
  name: string;
  qualifications: string;
  specialty: string;
  hospital: string;
  chamber: string;
  address: string;
  visitTime: string;
};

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
 * The English identity is replaced on apply, so the Bangla one must follow:
 * the directory's own Bengali wins, then the transliteration of the new English
 * fields, and only then whatever the pad held before. Otherwise stale Bangla
 * from the previous doctor survives and no longer matches the English name.
 */
export function bengaliFieldsForDoctor(
  current: DoctorProfile,
  profile: ProviderDirectoryItem,
  generated: BengaliValues,
): BengaliDoctorFields {
  return {
    name_bn: pick(profile.display_name_bn, generated.name, current.name_bn),
    degrees_bn: pick(profile.qualifications_bn, generated.qualifications, current.degrees_bn),
    specialty_bn: pick(profile.specialty_bn, generated.specialty, current.specialty_bn),
    hospital_bn: pick(profile.hospital_bn, generated.hospital, current.hospital_bn),
    chamber_name_bn: pick(generated.chamber, current.chamber_name_bn),
    chamber_address_bn: pick(profile.address_bn, generated.address, current.chamber_address_bn),
    visit_time_bn: pick(generated.visitTime, current.visit_time_bn),
  };
}
