import medicinesRaw from "../../offline/public/medicines.json";
import directoryRaw from "../../dist-offline/directory.json";

export interface Drug {
  brand: string;
  generic: string;
  strength: string;
  form: string;
  maker: string;
  haystack: string;
}

export interface Facility {
  kind: "hospital" | "clinic";
  name: string;
  address?: string;
  specialty?: string;
  haystack: string;
}

export interface Catalog {
  drugs: Drug[];
  facilities: Facility[];
}

function normalize(s: string): string {
  return s.toLowerCase();
}

function buildCatalog(): Catalog {
  const drugs: Drug[] = (medicinesRaw as string[][]).map(
    ([brand, generic, strength, form, maker]) => {
      const fields = [brand, generic, strength, form, maker].map(normalize);
      return {
        brand,
        generic,
        strength,
        form,
        maker,
        haystack: fields.join(" · "),
      };
    },
  );

  const facilities: Facility[] = (
    directoryRaw as { rows: Record<string, string>[] }
  ).rows.map((row) => {
    const kind = row.kind === "hospital" ? "hospital" : "clinic";
    const address = row.address || undefined;
    const specialty = row.specialty || undefined;
    return {
      kind: kind as Facility["kind"],
      name: row.name,
      address,
      specialty,
      haystack: normalize([row.name, address ?? "", specialty ?? ""].join(" · ")),
    };
  });

  return { drugs, facilities };
}

export function searchDrugs(
  drugs: Drug[],
  query: string,
  limit = 60,
): Drug[] {
  const tokens = normalize(query).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  const scored: { drug: Drug; score: number }[] = [];
  for (const drug of drugs) {
    let score = 3;
    const brand = normalize(drug.brand);
    for (const token of tokens) {
      if (!drug.haystack.includes(token)) {
        score = -1;
        break;
      }
      if (brand.startsWith(token)) score = Math.min(score, 0);
      else if (brand.includes(token)) score = Math.min(score, 1);
      else score = Math.min(score, 2);
    }
    if (score >= 0) scored.push({ drug, score });
    if (scored.length > 400) break;
  }
  return scored
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((s) => s.drug);
}

export function searchFacilities(
  facilities: Facility[],
  query: string,
  limit = 60,
): Facility[] {
  const tokens = normalize(query).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  const out: Facility[] = [];
  for (const facility of facilities) {
    if (tokens.every((token) => facility.haystack.includes(token))) {
      out.push(facility);
      if (out.length >= limit) break;
    }
  }
  return out;
}

export async function loadCatalog(): Promise<Catalog> {
  return buildCatalog();
}

export function getCatalog(): Catalog {
  return buildCatalog();
}
