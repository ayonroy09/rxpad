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
    chamber_name_bn: "",
    chamber_address_bn: "",
    visit_time_bn: "",
  } as unknown as DoctorProfile;

  const doctor = {
    display_name_en: "Dr. Md. Abdul Karim",
    display_name_bn: null,
    qualifications_en: "MBBS, FCPS",
    qualifications_bn: null,
    specialty_en: "Medicine",
    specialty_bn: null,
    hospital_en: "Dhaka Medical",
    hospital_bn: null,
    chamber_en: "Popular Diagnostic Centre",
    address_en: "Dhanmondi, Dhaka",
    address_bn: null,
  } as unknown as ProviderDirectoryItem;

  test("a newly applied doctor replaces the previous doctor's Bengali instead of keeping it", () => {
    const stale = { ...base, name_bn: "ডা. আগের ডাক্তার" };
    const generated = {
      name: "ডা. আবদুল কারিম",
      qualifications: "",
      specialty: "",
      hospital: "",
      chamber: "",
      address: "",
      visitTime: "",
    };
    expect(bengaliFieldsForDoctor(stale, doctor, generated).name_bn).toBe("ডা. আবদুল কারিম");
  });

  test("English is never written into a Bengali field when transliteration exists", () => {
    const generated = {
      name: "ডা. আবদুল কারিম",
      qualifications: "এমবিবিএস, এফসিপিএস",
      specialty: "মেডিসিন",
      hospital: "ঢাকা মেডিকেল",
      chamber: "পপুলার ডায়াগনস্টিক সেন্টার",
      address: "ধানমন্ডি, ঢাকা",
      visitTime: "শনি–বৃহস্পতি সন্ধ্যা ৬টা–৯টা",
    };
    const filled = bengaliFieldsForDoctor(base, doctor, generated);
    expect(filled.chamber_name_bn).toBe("পপুলার ডায়াগনস্টিক সেন্টার");
    expect(filled.visit_time_bn).toBe("শনি–বৃহস্পতি সন্ধ্যা ৬টা–৯টা");
    expect(filled.degrees_bn).toBe("এমবিবিএস, এফসিপিএস");
  });

  test("directory Bengali wins over transliteration, and existing values survive when nothing is generated", () => {
    const withBn = { ...doctor, display_name_bn: "ডাঃ মোঃ আবদুল করিম" } as ProviderDirectoryItem;
    const generated = {
      name: "ডা. আবদুল কারিম",
      qualifications: "",
      specialty: "",
      hospital: "",
      chamber: "",
      address: "",
      visitTime: "",
    };
    const filled = bengaliFieldsForDoctor(
      { ...base, hospital_bn: "আগের হাসপাতাল" },
      withBn,
      generated,
    );
    expect(filled.name_bn).toBe("ডাঃ মোঃ আবদুল করিম");
    expect(filled.hospital_bn).toBe("আগের হাসপাতাল");
  });
});
