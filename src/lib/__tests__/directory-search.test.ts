import { describe, expect, test } from "vitest";
import { buildPhraseFilter, buildWordFilter } from "../directory-search";
import {
  banglaFacilityName,
  clinicFieldsFromDirectory,
  matchesDirectoryRow,
} from "../clinic-apply";
import type { DoctorProfile } from "../rx-types";

describe("buildWordFilter", () => {
  test("every word must match, in any column", () => {
    expect(buildWordFilter("niramoy clinic", "clinic")).toBe(
      "and(or(display_name_en.ilike.%niramoy%,chamber_en.ilike.%niramoy%),or(display_name_en.ilike.%clinic%,chamber_en.ilike.%clinic%))",
    );
  });

  test("a full name that includes the facility kind still finds the row", () => {
    // "Niramoy Clinic Hospital" → the unmatched word is dropped, not zeroing results.
    const filter = buildWordFilter("niramoy clinic hospital", "clinic");
    expect(filter).toContain("niramoy");
    expect(filter).toContain("clinic");
    expect(filter).toContain("hospital");
    expect(filter.startsWith("and(or(")).toBe(true);
  });

  test("doctor search includes bmdc_no", () => {
    const filter = buildWordFilter("alim 12345", "doctor");
    expect(filter).toContain("bmdc_no.ilike.%alim%");
    expect(filter).toContain("bmdc_no.ilike.%12345%");
  });

  test("caps at six words to keep the URL sane", () => {
    const filter = buildWordFilter("a b c d e f g h i j", "clinic");
    expect(filter.match(/ilike/g)?.length).toBe(6 * 2);
  });

  test("empty term falls back to the phrase filter", () => {
    expect(buildWordFilter("   ", "clinic")).toBe(buildPhraseFilter("   ", "clinic"));
  });
});

describe("offline directory apply", () => {
  const base = {
    user_id: "u1",
    clinic_name_en: "Old Clinic",
    chamber_name_bn: "পুরনো চেম্বার",
    clinic_address_en: "Old address",
    chamber_address_bn: "পুরনো ঠিকানা",
    chamber_mobile: "01710000000",
    appointment_phone: "01710000000",
  } as unknown as DoctorProfile;

  test("matches every word in any order", () => {
    const row = { name: "Niramoy Clinic Hospital", address: "Mirpur, Dhaka" };
    expect(matchesDirectoryRow(row, "niramoy hospital")).toBe(true);
    expect(matchesDirectoryRow(row, "hospital mirpur dhaka")).toBe(true);
    expect(matchesDirectoryRow(row, "niramoy sylhet")).toBe(false);
    expect(matchesDirectoryRow(row, "   ")).toBe(false);
  });

  test("a picked clinic fills the English fields", () => {
    const { fields } = clinicFieldsFromDirectory(base, {
      name: "Niramoy Clinic",
      address: "Mirpur 12, Dhaka",
      phone: "01711000000",
    });
    expect(fields.clinic_name_en).toBe("Niramoy Clinic");
    expect(fields.clinic_address_en).toBe("Mirpur 12, Dhaka");
    expect(fields.chamber_mobile).toBe("01711000000");
    expect(fields.appointment_phone).toBe("01711000000");
  });

  test("Bangla is written only when every word is known, never transliterated", () => {
    // "Niramoy" is not a known word: writing নিরামোয here would be nonsense.
    const unknown = clinicFieldsFromDirectory(base, { name: "Niramoy General Hospital" });
    expect(unknown.banglaName).toBe(false);
    expect(unknown.fields.chamber_name_bn).toBe("পুরনো চেম্বার");

    const known = clinicFieldsFromDirectory(base, { name: "Dhaka Dental College Hospital" });
    expect(known.banglaName).toBe(true);
    expect(known.fields.chamber_name_bn).toBe("ঢাকা ডেন্টাল কলেজ হাসপাতাল");
  });

  test("banglaFacilityName refuses a name it cannot spell", () => {
    expect(banglaFacilityName("Square Hospital")).toBeNull();
    expect(banglaFacilityName("Upazila Health Complex")).toBe("উপজেলা হেলথ কমপ্লেক্স");
  });

  test("a row with no address or phone keeps what the doctor already typed", () => {
    const { fields } = clinicFieldsFromDirectory(base, { name: "Popular Diagnostic" });
    expect(fields.clinic_name_en).toBe("Popular Diagnostic");
    expect(fields.clinic_address_en).toBe("Old address");
    expect(fields.chamber_mobile).toBe("01710000000");
  });
});
