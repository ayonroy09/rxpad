import { describe, expect, test } from "bun:test";
import { transliterate } from "../bengali-translit";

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
