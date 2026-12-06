import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { ScrapedMedicine, ScrapedProvider } from "@/lib/scrape.server";

type AdminClient = SupabaseClient<Database>;

const norm = (value: string) => value.toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Insert shared catalogue rows that are not already stored.
 * Manual de-dup (instead of upsert) because the shared rows use partial indexes.
 */
export async function upsertMedicines(
  admin: AdminClient,
  items: ScrapedMedicine[],
): Promise<{ inserted: number; skipped: number }> {
  if (!items.length) return { inserted: 0, skipped: 0 };
  const refs = items.map((item) => item.source_ref);
  const existing = await admin
    .from("medicine_catalog")
    .select("source_ref")
    .is("owner_id", null)
    .eq("source_name", "MedEx")
    .in("source_ref", refs);
  const known = new Set(
    ((existing.data ?? []) as { source_ref: string | null }[])
      .map((row) => row.source_ref)
      .filter(Boolean) as string[],
  );

  const seen = new Set<string>();
  const rows = items
    .filter((item) => {
      if (known.has(item.source_ref) || seen.has(item.source_ref)) return false;
      seen.add(item.source_ref);
      return true;
    })
    .map((item) => ({
      owner_id: null,
      brand_name: item.brand_name,
      generic_name: item.generic_name,
      strength: item.strength,
      dosage_form: item.dosage_form,
      manufacturer: item.manufacturer,
      registration_status: "active",
      is_active: true,
      source_name: "MedEx",
      source_ref: item.source_ref,
    }));

  if (!rows.length) return { inserted: 0, skipped: items.length };
  const { error } = await admin.from("medicine_catalog").insert(rows);
  if (error && !`${error.message}`.includes("duplicate key")) throw error;
  return { inserted: rows.length, skipped: items.length - rows.length };
}

/** Store doctors and, from their chambers, the clinics they practise at. */
export async function upsertProviders(
  admin: AdminClient,
  items: ScrapedProvider[],
): Promise<{ doctors: number; clinics: number }> {
  if (!items.length) return { doctors: 0, clinics: 0 };
  const source = "doctorbangladesh.com";
  const refs = items.map((item) => item.source_ref);

  const existing = await admin
    .from("provider_directory")
    .select("id, source_ref")
    .eq("source_name", source)
    .in("source_ref", refs);
  const known = new Map(
    ((existing.data ?? []) as { id: string; source_ref: string }[]).map((row) => [
      row.source_ref,
      row.id,
    ]),
  );

  const now = new Date().toISOString();
  let doctors = 0;
  for (const item of items) {
    const row = {
      entity_type: "doctor",
      display_name_en: item.display_name_en,
      qualifications_en: item.qualifications_en,
      specialty_en: item.specialty_en,
      hospital_en: item.hospital_en,
      bmdc_no: item.bmdc_no,
      address_en: item.address_en,
      mobile: item.mobile,
      website: item.website,
      logo_url: item.logo_url,
      chamber_en: item.chamber_en,
      visit_time_en: item.visit_time_en,
      source_name: source,
      source_ref: item.source_ref,
      verified_at: now,
      data_updated_at: now,
      is_active: true,
    };
    const id = known.get(item.source_ref);
    if (id) {
      await admin.from("provider_directory").update(row).eq("id", id);
    } else {
      const { error } = await admin.from("provider_directory").insert(row);
      if (error && !`${error.message}`.includes("duplicate key")) throw error;
    }
    doctors += 1;
  }

  // Derive clinics from chambers, keeping the practising doctors' names on them.
  const chambers = new Map<string, { name: string; address: string; doctors: string[] }>();
  for (const item of items) {
    const name = item.chamber_en || item.hospital_en;
    if (!name) continue;
    const key = norm(name);
    const entry = chambers.get(key) ?? { name, address: item.address_en, doctors: [] };
    if (!entry.address) entry.address = item.address_en;
    if (!entry.doctors.includes(item.display_name_en)) entry.doctors.push(item.display_name_en);
    chambers.set(key, entry);
  }

  let clinics = 0;
  for (const [key, entry] of chambers) {
    const ref = `clinic:${key}`;
    const found = await admin
      .from("provider_directory")
      .select("id, doctor_names")
      .eq("source_name", source)
      .eq("source_ref", ref)
      .maybeSingle();
    const merged = Array.from(
      new Set([...(found.data?.doctor_names ?? []), ...entry.doctors]),
    ).slice(0, 40);
    const row = {
      entity_type: "clinic",
      display_name_en: entry.name,
      address_en: entry.address,
      chamber_en: entry.name,
      doctor_names: merged,
      source_name: source,
      source_ref: ref,
      verified_at: now,
      data_updated_at: now,
      is_active: true,
    };
    if (found.data?.id) {
      await admin.from("provider_directory").update(row).eq("id", found.data.id);
    } else {
      const { error } = await admin.from("provider_directory").insert(row);
      if (error && !`${error.message}`.includes("duplicate key")) throw error;
    }
    clinics += 1;
  }

  return { doctors, clinics };
}
