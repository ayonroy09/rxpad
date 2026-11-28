// Data updates without any hosting: paste the link of a Google Sheet published
// to the web as CSV ("File › Share › Publish to web › CSV"), and its rows are
// merged into the clinic search. Works key-free and offline afterwards.

import type { Facility } from "./data";

export interface CustomFacility {
  name: string;
  address?: string;
  specialty?: string;
  source?: string;
}

export function loadCustomFacilities(): CustomFacility[] {
  try {
    const raw = localStorage.getItem("rx2.customFacilities");
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as CustomFacility[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomFacilities(list: CustomFacility[]) {
  localStorage.setItem("rx2.customFacilities", JSON.stringify(list));
}

export function clearCustomFacilities() {
  localStorage.removeItem("rx2.customFacilities");
}

/** Merge custom entries into the bundled facility catalog for search. */
export function withCustomFacilities(catalog: Facility[]): Facility[] {
  const custom = loadCustomFacilities().map((c): Facility => {
    const f: Facility = { name: c.name, address: c.address, kind: "clinic", haystack: "" };
    return f;
  });
  const seen = new Set(catalog.map((f) => `${f.name}|${f.address ?? ""}`));
  return [...custom.filter((f) => !seen.has(`${f.name}|${f.address ?? ""}`)), ...catalog];
}

/** Turn a normal Google Sheets share/edit link (or any URL) into a CSV export URL. */
export function toCsvUrl(url: string): string {
  const u = url.trim();
  if (/\/spreadsheets\/d\/e\//.test(u) || /[?&](output|format)=csv/.test(u)) return u;
  const m = u.match(
    /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]+)(?:\/[^?#]*)?(?:[?#].*)?$/,
  );
  if (m) {
    const gid = u.match(/[#&?]gid=(\d+)/);
    return `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv${gid ? `&gid=${gid[1]}` : ""}`;
  }
  return u;
}

/** Minimal RFC 4180 CSV parser (quoted fields, doubled quotes, CRLF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.length > 1 || row[0] !== "") rows.push(row);
  return rows;
}

const pick = (headers: string[], row: string[], names: string[]): string | undefined => {
  const i = headers.findIndex((h) => names.includes(h.trim().toLowerCase()));
  const v = i >= 0 ? (row[i] ?? "").trim() : "";
  return v || undefined;
};

/** Convert CSV rows (first row = headers) into clinic entries. */
export function rowsToFacilities(rows: string[][]): CustomFacility[] {
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const hasNameCol = headers.some((h) => /^(name|clinic|facility|hospital|clinic name)/.test(h));
  return rows
    .slice(hasNameCol ? 1 : 0)
    .map((row, idx) => {
      const name = hasNameCol
        ? (pick(headers, row, ["name", "clinic", "facility", "hospital", "clinic name"]) ?? "")
        : (row[0] ?? "").trim();
      return {
        name,
        address: hasNameCol
          ? pick(headers, row, ["address", "location", "city"])
          : (row[1] ?? "").trim() || undefined,
        specialty: pick(headers, row, ["specialty", "type", "speciality", "department"]),
        source: `sheet-row-${idx + (hasNameCol ? 2 : 1)}`,
      };
    })
    .filter((f) => f.name);
}

export async function fetchSheetFacilities(url: string): Promise<CustomFacility[]> {
  const res = await fetch(toCsvUrl(url));
  if (!res.ok) throw new Error(`http-${res.status}`);
  const text = await res.text();
  if (/^\s*</.test(text)) throw new Error("not-csv");
  return rowsToFacilities(parseCsv(text));
}
