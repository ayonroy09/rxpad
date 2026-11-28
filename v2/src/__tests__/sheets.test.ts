import { describe, expect, test } from "bun:test";
import { parseCsv, rowsToFacilities, toCsvUrl, withCustomFacilities } from "../sheets";

if (typeof globalThis.localStorage === "undefined") {
  const store = new Map<string, string>();
  (globalThis as unknown as { localStorage: Pick<Storage, "getItem" | "setItem" | "removeItem"> }).localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => void store.set(k, String(v)),
    removeItem: (k) => void store.delete(k),
  };
}

describe("toCsvUrl", () => {
  test("converts a Google Sheets edit link to a CSV export URL", () => {
    expect(
      toCsvUrl("https://docs.google.com/spreadsheets/d/1AbC_d-9/edit#gid=42"),
    ).toBe("https://docs.google.com/spreadsheets/d/1AbC_d-9/export?format=csv&gid=42");
  });

  test("keeps an already-published CSV URL as is", () => {
    const u = "https://docs.google.com/spreadsheets/d/e/2PACX-abc/pub?output=csv";
    expect(toCsvUrl(u)).toBe(u);
  });
});

describe("parseCsv", () => {
  test("handles quoted fields with commas, doubled quotes and CRLF", () => {
    const rows = parseCsv('Name,Address\r\n"Haspatal, Ltd","Say ""hello"""\r\nNiramoy,Dhaka\n');
    expect(rows).toEqual([
      ["Name", "Address"],
      ['Haspatal, Ltd', 'Say "hello"'],
      ["Niramoy", "Dhaka"],
    ]);
  });

  test("skips blank lines", () => {
    expect(parseCsv("a,b\n\n\nc,d\n")).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
  });
});

describe("rowsToFacilities", () => {
  test("maps header columns case-insensitively and drops empty names", () => {
    const facs = rowsToFacilities([
      ["Clinic Name", "Location", "Specialty"],
      ["Niramoy Clinic", "Dhaka", "Cardiology"],
      ["", "Khulna", ""],
    ]);
    expect(facs).toHaveLength(1);
    expect(facs[0]).toMatchObject({ name: "Niramoy Clinic", address: "Dhaka" });
  });

  test("headerless CSV uses the first column as the name", () => {
    expect(rowsToFacilities([["Some Clinic", "Sylhet"], ["Another", "Barisal"]])[0]).toMatchObject({
      name: "Some Clinic",
      address: "Sylhet",
    });
  });
});

describe("withCustomFacilities", () => {
  test("prepends custom entries and dedupes against the catalog", () => {
    const catalog = [
      { name: "Bundled", address: "Dhaka", kind: "clinic" as const, haystack: "bundled" },
    ];
    const custom = [{ name: "Bundled", address: "Dhaka" }, { name: "Sheet Clinic", address: "Faridpur" }];
    const original = localStorage.getItem("rx2.customFacilities");
    localStorage.setItem("rx2.customFacilities", JSON.stringify(custom));
    try {
      const all = withCustomFacilities(catalog);
      expect(all).toHaveLength(2);
      expect(all[0].name).toBe("Sheet Clinic");
    } finally {
      if (original === null) localStorage.removeItem("rx2.customFacilities");
      else localStorage.setItem("rx2.customFacilities", original);
    }
  });
});
