/**
 * PostgREST filter builders for provider directory search.
 * Kept pure so the word-matching behaviour can be regression-tested.
 */

export type ProviderType = "doctor" | "clinic";

export const PROVIDER_SEARCH_COLUMNS: Record<ProviderType, string[]> = {
  doctor: ["display_name_en", "bmdc_no"],
  clinic: ["display_name_en", "chamber_en"],
};

/**
 * Filter matching the whole phrase as one substring, per column.
 * "Niramoy Clinic" matches "Niramoy Clinic" but "Niramoy Clinic Hospital" does not.
 */
export function buildPhraseFilter(term: string, type: ProviderType): string {
  return PROVIDER_SEARCH_COLUMNS[type]
    .map((column) => `${column}.ilike.%${term}%`)
    .join(",");
}

/**
 * Filter requiring every word of the query to appear somewhere in the row's
 * searchable columns, in any order: `and(or(col1..w1,col2..w1),or(col1..w2,col2..w2))`.
 * Lets "Niramoy Clinic Hospital" find "Niramoy Clinic" (the unmatched word is
 * dropped instead of zeroing the results).
 */
export function buildWordFilter(term: string, type: ProviderType, maxWords = 6): string {
  const words = term.split(/\s+/).filter(Boolean).slice(0, maxWords);
  if (!words.length) return buildPhraseFilter(term, type);
  const columns = PROVIDER_SEARCH_COLUMNS[type];
  const perWord = words.map(
    (word) =>
      `or(${columns.map((column) => `${column}.ilike.%${word}%`).join(",")})`,
  );
  return `and(${perWord.join(",")})`;
}
