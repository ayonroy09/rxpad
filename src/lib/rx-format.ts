import type { DoctorProfile } from "./rx-types";

/** Formats an ISO or YYYY-MM-DD date in local time so UTC offsets never shift the day. */
export function formatRxDate(d?: string | null): string {
  if (!d) return "";
  try {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d.trim());
    const date = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(d);
    if (Number.isNaN(date.getTime())) return d;
    return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  } catch {
    return d;
  }
}

/** Abbreviates standard dosage forms cleanly for Bangladeshi prescription headings. */
export function formatDosageForm(form?: string): string {
  const value = form?.trim();
  if (!value) return "";
  const abbreviations: Record<string, string> = {
    tablet: "Tab.",
    capsule: "Cap.",
    syrup: "Syp.",
    suspension: "Susp.",
    injection: "Inj.",
    inhaler: "Inhaler",
    cream: "Cream",
    ointment: "Oint.",
    drops: "Drops",
    sachet: "Sachet",
  };
  return abbreviations[value.toLocaleLowerCase()] ?? value;
}

/** Extracts a 3-slot morning+noon+night triplet when the dose matches `a+b+c`. */
export function parseDoseTriplet(dose?: string): [string, string, string] | null {
  const raw = dose?.trim();
  if (!raw) return null;
  const cleaned = raw.replace(/\s*(টি|টা|চামচ|মি\.লি\.|ml|mg|drops?|puffs?)\s*$/i, "").trim();
  const parts = cleaned.split("+").map((p) => p.trim());
  if (parts.length !== 3 || parts.some((p) => !p)) return null;
  return [parts[0], parts[1], parts[2]];
}

/** Returns true when a custom uploaded or non-legacy logo URL is set on the profile. */
export function hasCustomLogo(doctor: DoctorProfile): boolean {
  const raw = doctor.logo_url?.trim();
  if (!raw) return false;
  return !/ayadimeuqxbaxbgkuqgc\.supabase\.co\/storage\/v1\/object\/sign\//i.test(raw);
}

/** Suppresses duplicate off-day text when the visiting-hours line already contains it. */
export function formatOffDay(visitTime?: string | null, offDay?: string | null): string {
  const off = (offDay ?? "").trim();
  if (!off) return "";
  const visit = (visitTime ?? "").trim();
  if (visit && visit.toLocaleLowerCase().includes(off.toLocaleLowerCase())) return "";
  return off;
}

/** Joins optional email and stripped website URL with a crisp middot separator. */
export function formatContactLine(email?: string | null, website?: string | null): string {
  const cleanEmail = (email ?? "").trim();
  const cleanSite = (website ?? "")
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/+$/, "");
  return [cleanEmail, cleanSite].filter(Boolean).join(" · ");
}
