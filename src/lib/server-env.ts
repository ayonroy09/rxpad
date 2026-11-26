/**
 * Supabase settings for server functions running on the deployed Worker.
 *
 * The build already bakes VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY into
 * the bundle (both are public values, protected by row-level security), so a
 * Worker deployed without runtime bindings still reaches the database. Runtime
 * process.env wins when it is set, e.g. on a host that injects variables.
 */
type EnvRecord = Record<string, string | undefined>;

export function resolveSupabaseServerEnv(input: {
  runtime?: EnvRecord;
  builtUrl?: string;
  builtKey?: string;
}): { url: string; key: string; missing: string[] } {
  const url = String(input.runtime?.["SUPABASE_URL"] || input.builtUrl || "");
  const key = String(
    input.runtime?.["SUPABASE_PUBLISHABLE_KEY"] || input.builtKey || "",
  );
  const missing = [
    ...(url ? [] : ["SUPABASE_URL"]),
    ...(key ? [] : ["SUPABASE_PUBLISHABLE_KEY"]),
  ];
  return { url, key, missing };
}

export function supabaseServerEnv() {
  return resolveSupabaseServerEnv({
    runtime: typeof process === "undefined" ? undefined : process.env,
    // Literal member access only: vite.config.ts defines these exact expressions.
    builtUrl: import.meta.env.VITE_SUPABASE_URL,
    builtKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  });
}
