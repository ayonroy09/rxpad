import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { MedicineCatalogItem, ProviderDirectoryItem } from "@/lib/rx-types";

const clean = (value: string) =>
  value
    .replace(/[%_,().*"'\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Medicine search: local catalog first, live MedEx fallback, then cache the hits. */
export const searchMedicines = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { term: string }) => ({ term: String(data.term ?? "") }))
  .handler(async ({ data, context }): Promise<MedicineCatalogItem[]> => {
    const term = clean(data.term).slice(0, 60);
    if (term.length < 2) return [];

    const columns =
      "id, brand_name, generic_name, strength, dosage_form, manufacturer, source_name";

    // Brand matches come first so typing "nap" shows Napa before Naproxen brands.
    const runLocal = async () => {
      const [brands, others] = await Promise.all([
        context.supabase
          .from("medicine_catalog")
          .select(columns)
          .eq("is_active", true)
          .ilike("brand_name", `${term}%`)
          .order("brand_name")
          .limit(15),
        context.supabase
          .from("medicine_catalog")
          .select(columns)
          .eq("is_active", true)
          .or(`generic_name.ilike.${term}%,manufacturer.ilike.${term}%`)
          .order("brand_name")
          .limit(15),
      ]);
      const seen = new Set<string>();
      const rows = [
        ...((brands.data ?? []) as MedicineCatalogItem[]),
        ...((others.data ?? []) as MedicineCatalogItem[]),
      ].filter((row) => (seen.has(row.id) ? false : (seen.add(row.id), true)));
      return { rows, brandCount: (brands.data ?? []).length };
    };

    const local = await runLocal();
    // Only skip the live lookup when the typed brand itself is already known.
    if (local.brandCount >= 3) return local.rows.slice(0, 24);
    const localHits = local.rows;

    const { searchMedexBrands } = await import("@/lib/scrape.server");
    const scraped = await searchMedexBrands(term);
    if (!scraped.length) return localHits;

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { upsertMedicines } = await import("@/lib/directory.server");
    try {
      await upsertMedicines(supabaseAdmin as never, scraped);
    } catch {
      // Caching is best-effort; the live results below still reach the doctor.
    }

    const merged = (await runLocal()).rows;
    if (merged.length) return merged.slice(0, 24);

    // Database could not store them (e.g. index mismatch) — still show live hits.
    return scraped.map((item, index) => ({
      id: `live-${item.source_ref}-${index}`,
      brand_name: item.brand_name,
      generic_name: item.generic_name,
      strength: item.strength,
      dosage_form: item.dosage_form,
      manufacturer: item.manufacturer,
      source_name: "MedEx (live)",
    }));
  });

/** Doctor / clinic search: stored directory first, live public listing as fallback. */
export const searchProviders = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { term: string; type: "doctor" | "clinic" }) => ({
    term: String(data.term ?? ""),
    type: data.type === "clinic" ? ("clinic" as const) : ("doctor" as const),
  }))
  .handler(async ({ data, context }): Promise<ProviderDirectoryItem[]> => {
    const term = clean(data.term).slice(0, 80);
    if (term.length < 2) return [];

    const columns =
      "id, entity_type, display_name_en, display_name_bn, qualifications_en, qualifications_bn, specialty_en, specialty_bn, hospital_en, hospital_bn, bmdc_no, address_en, address_bn, mobile, email, website, logo_url, source_name, source_ref, verified_at, chamber_en, visit_time_en, doctor_names";

    const filters =
      data.type === "doctor"
        ? `display_name_en.ilike.%${term}%,bmdc_no.ilike.${term}%`
        : `display_name_en.ilike.%${term}%,chamber_en.ilike.%${term}%`;

    // Direct table reads are admin-only; signed-in users search through this function.
    void context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const local = await supabaseAdmin
      .from("provider_directory")
      .select(columns)
      .eq("entity_type", data.type)
      .eq("is_active", true)
      .or(filters)
      .limit(20);

    const localHits = (local.data ?? []) as unknown as ProviderDirectoryItem[];
    if (localHits.length >= 3 || data.type === "clinic") {
      if (localHits.length) return localHits;
      // Full-phrase miss ("Niramoy Clinic Hospital" vs "Niramoy Clinic"):
      // retry word-by-word so an unmatched extra word does not zero the results.
      const { buildWordFilter } = await import("@/lib/directory-search");
      const word = await supabaseAdmin
        .from("provider_directory")
        .select(columns)
        .eq("entity_type", data.type)
        .eq("is_active", true)
        .or(buildWordFilter(term, data.type))
        .limit(20);
      return (word.data ?? []) as unknown as ProviderDirectoryItem[];
    }
    return localHits;

    const { searchDoctorsLive } = await import("@/lib/scrape.server");
    const scraped = await searchDoctorsLive(term);
    if (!scraped.length) return localHits;

    const { upsertProviders } = await import("@/lib/directory.server");
    try {
      await upsertProviders(supabaseAdmin, scraped);
    } catch {
      // Caching is best-effort; keep local results.
    }

    const refreshed = await supabaseAdmin
      .from("provider_directory")
      .select(columns)
      .eq("entity_type", "doctor")
      .eq("is_active", true)
      .or(filters)
      .limit(20);

    const refreshedRows = (refreshed.data ?? []) as unknown as ProviderDirectoryItem[];
    return refreshedRows.length ? refreshedRows : localHits;
  });
