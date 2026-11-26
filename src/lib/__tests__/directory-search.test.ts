import { describe, expect, test } from "bun:test";
import { buildPhraseFilter, buildWordFilter } from "../directory-search";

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
