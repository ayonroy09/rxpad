import { describe, expect, test } from "bun:test";
import { transliterate } from "../bengali-translit";
import { bengaliFieldsForDoctor } from "../bengali-apply";
import type { DoctorProfile, ProviderDirectoryItem } from "../rx-types";

describe("transliterate", () => {
  test("translates degree abbreviations from the dictionary", () => {
    expect(transliterate("MBBS, FCPS (Medicine)")).toBe("এমবিবিএস, এফসিপিএস (মেডিসিন)");
  });

  test("translates titles", () => {
    const out = transliterate("Dr. Abdul Karim");
    expect(out).toContain("ডা.");
  });

  test("leaves already-Bengali text untouched", () => {
    expect(transliterate("ডা. আব্দুল করিম")).toBe("ডা. আব্দুল করিম");
  });

  test("keeps digits and punctuation", () => {
    expect(transliterate("Room 101, Floor 3")).toContain("101");
  });

  test("returns empty string for empty input", () => {
    expect(transliterate("")).toBe("");
    expect(transliterate("   ")).toBe("");
  });
});

describe("bengaliFieldsForDoctor", () => {
  const base = {
    name_bn: "",
    degrees_bn: "",
    specialty_bn: "",
    hospital_bn: "",
    chamber_name_bn: "চেম্বার",
    chamber_address_bn: "ঠিকানা",
    visit_time_bn: "সন্ধ্যা ৬টা",
  } as unknown as DoctorProfile;

  const doctor = {
    display_name_en: "Dr. Md. Abdul Karim",
    display_name_bn: null,
    qualifications_en: "MBBS, FCPS (Medicine)",
    qualifications_bn: null,
    specialty_en: "Interventional Pain Medicine",
    specialty_bn: null,
    hospital_en: "Dhaka Medical",
    hospital_bn: null,
    chamber_en: "Popular Diagnostic Centre",
    address_en: "Dhanmondi, Dhaka",
    address_bn: null,
  } as unknown as ProviderDirectoryItem;

  test("directory Bangla is used when the directory has it", () => {
    const withBn = {
      ...doctor,
      display_name_bn: "ডাঃ মোঃ আবদুল করিম",
      qualifications_bn: "এমবিবিএস, এফসিপিএস (মেডিসিন)",
    } as ProviderDirectoryItem;
    const filled = bengaliFieldsForDoctor(base, withBn);
    expect(filled.name_bn).toBe("ডাঃ মোঃ আবদুল করিম");
    expect(filled.degrees_bn).toBe("এমবিবিএস, এফসিপিএস (মেডিসিন)");
  });

  test("no machine Bangla is written for a doctor the directory has no Bangla for", () => {
    const stale = { ...base, name_bn: "ডা. আগের ডাক্তার" };
    const filled = bengaliFieldsForDoctor(stale, doctor);
    // Cleared, not the previous doctor's name and not transliterated garbage.
    expect(filled.name_bn).toBe("");
    expect(filled.specialty_bn).toBe("");
    expect(filled.degrees_bn).toBe("");
    expect(filled.hospital_bn).toBe("");
  });

  test("chamber details belong to the clinic and survive", () => {
    const filled = bengaliFieldsForDoctor(base, doctor);
    expect(filled.chamber_name_bn).toBe("চেম্বার");
    expect(filled.chamber_address_bn).toBe("ঠিকানা");
    expect(filled.visit_time_bn).toBe("সন্ধ্যা ৬টা");
  });
});
