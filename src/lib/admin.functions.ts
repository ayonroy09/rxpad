import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database, Tables } from "@/integrations/supabase/types";

type Sb = SupabaseClient<Database>;

async function assertAdmin(context: { supabase: Sb; userId: string }) {
  const { data, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  if (error || !data) throw new Error("Forbidden");
}

export type AdminOverview = {
  isAdmin: boolean;
  medicines: number;
  doctors: number;
  clinics: number;
  jobs: {
    kind: string;
    cursor: string | null;
    processed: number;
    status: string;
    last_error: string | null;
    updated_at: string;
  }[];
};

export const getAdminOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminOverview> => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) return { isAdmin: false, medicines: 0, doctors: 0, clinics: 0, jobs: [] };

    const { supabase } = context;
    const [meds, docs, clinics, jobs] = await Promise.all([
      supabase
        .from("medicine_catalog")
        .select("id", { count: "exact", head: true })
        .is("owner_id", null),
      supabase
        .from("provider_directory")
        .select("id", { count: "exact", head: true })
        .eq("entity_type", "doctor"),
      supabase
        .from("provider_directory")
        .select("id", { count: "exact", head: true })
        .eq("entity_type", "clinic"),
      supabase.from("import_jobs").select("*"),
    ]);

    return {
      isAdmin: true,
      medicines: meds.count ?? 0,
      doctors: docs.count ?? 0,
      clinics: clinics.count ?? 0,
      jobs: ((jobs.data ?? []) as Tables<"import_jobs">[]).map((job) => ({
        kind: job.kind,
        cursor: job.cursor ?? null,
        processed: job.processed ?? 0,
        status: job.status ?? "idle",
        last_error: job.last_error ?? null,
        updated_at: job.updated_at,
      })),
    };
  });

async function loadJob(admin: Sb, kind: string) {
  const { data } = await admin.from("import_jobs").select("*").eq("kind", kind).maybeSingle();
  return data;
}

async function saveJob(
  admin: Sb,
  kind: string,
  patch: Database["public"]["Tables"]["import_jobs"]["Update"],
) {
  await admin.from("import_jobs").update(patch).eq("kind", kind);
}

/** Import one batch of MedEx brand pages. Call repeatedly until done === true. */
export const runMedicineImportBatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { pages?: number }) => ({
    pages: Math.min(Math.max(Number(data?.pages ?? 4), 1), 8),
  }))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { fetchMedexBrandPage } = await import("@/lib/scrape.server");
    const { upsertMedicines } = await import("@/lib/directory.server");

    const { supabase } = context;
    const job = await loadJob(supabase, "medex_medicines");
    let page = Number(job?.cursor ?? 0) || 0;
    let processed = Number(job?.processed ?? 0);
    let inserted = 0;
    let done = false;

    await saveJob(supabase, "medex_medicines", { status: "running", last_error: null });

    try {
      for (let i = 0; i < data.pages; i += 1) {
        page += 1;
        const items = await fetchMedexBrandPage(page);
        if (!items.length) {
          done = true;
          break;
        }
        const result = await upsertMedicines(supabase as never, items);
        inserted += result.inserted;
        processed += items.length;
      }
    } catch (error) {
      await saveJob(supabase, "medex_medicines", {
        status: "error",
        last_error: `${(error as Error).message}`.slice(0, 500),
        cursor: String(page - 1),
        processed,
      });
      throw error;
    }

    await saveJob(supabase, "medex_medicines", {
      status: done ? "completed" : "paused",
      cursor: String(done ? page - 1 : page),
      processed,
    });

    return { page, processed, inserted, done };
  });

/** Import one batch of doctor listing pages. Call repeatedly until done === true. */
export const runDirectoryImportBatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { pages?: number }) => ({
    pages: Math.min(Math.max(Number(data?.pages ?? 3), 1), 6),
  }))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const scrape = await import("@/lib/scrape.server");
    const { upsertProviders } = await import("@/lib/directory.server");

    const { supabase } = context;
    const job = await loadJob(supabase, "provider_directory");
    // cursor = "cityIndex|pathIndex|page"
    const [cityIndex = 0, pathIndex = 0, pageNo = 0] = String(job?.cursor ?? "0|0|0")
      .split("|")
      .map((part) => Number(part) || 0);
    let ci = cityIndex;
    let pi = pathIndex;
    let page = pageNo;
    let processed = Number(job?.processed ?? 0);
    let imported = 0;
    let done = false;

    await saveJob(supabase, "provider_directory", { status: "running", last_error: null });

    try {
      let paths: string[] = [];
      let pathsCity = -1;

      for (let i = 0; i < data.pages; i += 1) {
        if (ci >= scrape.DIRECTORY_CITIES.length) {
          done = true;
          break;
        }
        if (pathsCity !== ci) {
          paths = await scrape.fetchCitySpecialtyPaths(scrape.DIRECTORY_CITIES[ci]);
          pathsCity = ci;
        }
        if (pi >= paths.length) {
          ci += 1;
          pi = 0;
          page = 0;
          continue;
        }
        page += 1;
        const items = await scrape.fetchDoctorListing(paths[pi], page);
        if (!items.length) {
          pi += 1;
          page = 0;
          continue;
        }
        const result = await upsertProviders(supabase as never, items);
        imported += result.doctors;
        processed += items.length;
      }
    } catch (error) {
      await saveJob(supabase, "provider_directory", {
        status: "error",
        last_error: `${(error as Error).message}`.slice(0, 500),
        cursor: `${ci}|${pi}|${Math.max(page - 1, 0)}`,
        processed,
      });
      throw error;
    }

    await saveJob(supabase, "provider_directory", {
      status: done ? "completed" : "paused",
      cursor: `${ci}|${pi}|${page}`,
      processed,
    });

    return {
      city: scrape.DIRECTORY_CITIES[Math.min(ci, scrape.DIRECTORY_CITIES.length - 1)],
      processed,
      imported,
      done,
    };
  });

export const resetImportJob = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { kind: string }) => ({ kind: String(data.kind) }))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    await saveJob(context.supabase, data.kind, {
      cursor: data.kind === "provider_directory" ? "0|0|0" : "0",
      processed: 0,
      status: "idle",
      last_error: null,
    });
    return { ok: true };
  });
