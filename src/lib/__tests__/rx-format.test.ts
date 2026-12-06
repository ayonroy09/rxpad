import { describe, expect, test } from "vitest";
import {
  formatContactLine,
  formatDosageForm,
  formatOffDay,
  formatRxDate,
  hasCustomLogo,
  parseDoseTriplet,
} from "../rx-format";
import { SERVER_CLINIC_LOGO, SERVER_CLINIC_WATERMARK, clinicArtwork } from "../branding-assets";
import { blankProfile } from "../profile-templates";
import { BN_FONTS, EN_FONTS, resolveBnFontStack, resolveEnFontStack } from "../rx-fonts";

describe("formatRxDate", () => {
  test("formats YYYY-MM-DD in local time without day shift", () => {
    expect(formatRxDate("2026-12-06")).toBe("06 Dec 2026");
  });

  test("returns empty string for empty inputs and raw text on invalid dates", () => {
    expect(formatRxDate("")).toBe("");
    expect(formatRxDate(null)).toBe("");
    expect(formatRxDate("not-a-date")).toBe("not-a-date");
  });
});

describe("formatDosageForm", () => {
  test("abbreviates standard Bangladeshi prescription dosage forms case-insensitively", () => {
    expect(formatDosageForm("tablet")).toBe("Tab.");
    expect(formatDosageForm("  CAPSULE ")).toBe("Cap.");
    expect(formatDosageForm("Syrup")).toBe("Syp.");
    expect(formatDosageForm("suspension")).toBe("Susp.");
    expect(formatDosageForm("Injection")).toBe("Inj.");
    expect(formatDosageForm("Ointment")).toBe("Oint.");
    expect(formatDosageForm("Inhaler")).toBe("Inhaler");
  });

  test("preserves unknown forms and handles blank values", () => {
    expect(formatDosageForm("Nasal Spray")).toBe("Nasal Spray");
    expect(formatDosageForm("")).toBe("");
    expect(formatDosageForm(undefined)).toBe("");
  });
});

describe("parseDoseTriplet", () => {
  test("parses English and Bangla 3-slot schedules and strips trailing unit suffixes", () => {
    expect(parseDoseTriplet("1+0+1")).toEqual(["1", "0", "1"]);
    expect(parseDoseTriplet("১ + ০ + ১ টি")).toEqual(["১", "০", "১"]);
    expect(parseDoseTriplet("0.5 + 0 + 0.5 ml")).toEqual(["0.5", "0", "0.5"]);
    expect(parseDoseTriplet("1+1+1 puffs")).toEqual(["1", "1", "1"]);
  });

  test("returns null for non-triplet or incomplete schedules", () => {
    expect(parseDoseTriplet("")).toBeNull();
    expect(parseDoseTriplet("1+0")).toBeNull();
    expect(parseDoseTriplet("1+0+")).toBeNull();
    expect(parseDoseTriplet("Once daily at bedtime")).toBeNull();
  });
});

describe("profile text helpers", () => {
  test("hasCustomLogo rejects missing and legacy expired signed URLs", () => {
    const base = { ...blankProfile(), user_id: "u1" };
    expect(hasCustomLogo(base)).toBe(false);
    expect(
      hasCustomLogo({
        ...base,
        logo_url:
          "https://ayadimeuqxbaxbgkuqgc.supabase.co/storage/v1/object/sign/profile-assets/x.png?token=abc",
      }),
    ).toBe(false);
    expect(
      hasCustomLogo({
        ...base,
        logo_url: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB",
      }),
    ).toBe(true);
  });

  test("formatOffDay hides duplicate off-day when visit_time already includes it", () => {
    expect(formatOffDay("Sat–Thu 5 PM–9 PM (Fri Closed)", "Fri Closed")).toBe("");
    expect(formatOffDay("Sat–Thu 5 PM–9 PM", "Friday Closed")).toBe("Friday Closed");
    expect(formatOffDay("Sat–Thu 5 PM–9 PM", "")).toBe("");
  });

  test("formatContactLine strips protocol and trailing slashes", () => {
    expect(formatContactLine("dr@chamber.example", "https://chamber.example/")).toBe(
      "dr@chamber.example · chamber.example",
    );
    expect(formatContactLine("", "http://clinic.bd///")).toBe("clinic.bd");
    expect(formatContactLine(null, null)).toBe("");
  });
});

describe("clinicArtwork", () => {
  test("preserves compact data:image/* base64 URLs saved offline", () => {
    const dataPng = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB";
    const dataSvg = "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=";
    expect(clinicArtwork(dataPng, "logo")).toBe(dataPng);
    expect(clinicArtwork(dataSvg, "watermark")).toBe(dataSvg);
  });

  test("rejects expired signed URLs, foreign buckets, and unsafe schemes", () => {
    expect(
      clinicArtwork(
        "https://ayadimeuqxbaxbgkuqgc.supabase.co/storage/v1/object/sign/profile-assets/logo.png?token=1",
        "logo",
      ),
    ).toBe(SERVER_CLINIC_LOGO);
    expect(clinicArtwork("javascript:alert(1)", "watermark")).toBe(SERVER_CLINIC_WATERMARK);
    expect(clinicArtwork("https://clinic.example.org/assets/seal.png", "logo")).toBe(
      "https://clinic.example.org/assets/seal.png",
    );
  });
});

describe("rx-fonts", () => {
  test("ships diverse offline Bengali and English fonts with safe default fallbacks", () => {
    expect(BN_FONTS.length).toBeGreaterThanOrEqual(20);
    expect(EN_FONTS.length).toBeGreaterThanOrEqual(10);
    expect(resolveBnFontStack(undefined)).toContain("SolaimanLipi");
    expect(resolveBnFontStack("tiro-bangla")).toContain("Tiro Bangla");
    expect(resolveBnFontStack("unknown-id")).toContain("SolaimanLipi");
    expect(resolveEnFontStack(undefined)).toContain("Georgia");
    expect(resolveEnFontStack("lora")).toContain("Lora");
  });
});
