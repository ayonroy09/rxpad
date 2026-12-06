import type { DoctorProfile } from "@/lib/rx-types";
import { supabase } from "@/integrations/supabase/client";

/**
 * Saved doctor+clinic profiles ("templates"). The active template feeds the
 * prescription pad; every template is a full DoctorProfile snapshot stored as
 * JSON so switching a profile never rewrites prescription history.
 */

export interface ProfileTemplate {
  id: string;
  user_id: string;
  display_name: string;
  is_active: boolean;
  data: Partial<DoctorProfile>;
  created_at: string;
  updated_at: string;
}

/** A fresh profile with every field empty, for "Add profile" starting from scratch. */
export const blankProfile = (): Omit<DoctorProfile, "user_id"> => ({
  practice_mode: "clinic",
  pad_design: "classic",
  doctor_description_en: "",
  doctor_description_bn: "",
  show_generic_manufacturer: true,
  bn_font: "solaiman-lipi",
  en_font: "georgia",
  name_en: "New profile",
  name_bn: "",
  degrees_en: "",
  degrees_bn: "",
  specialty_en: "",
  specialty_bn: "",
  hospital_en: "",
  hospital_bn: "",
  bmdc_no: "",
  chamber_name_bn: "",
  chamber_address_bn: "",
  clinic_name_en: "",
  clinic_address_en: "",
  clinic_email: "",
  clinic_website: "",
  appointment_phone: "",
  footer_note_bn: "",
  chamber_mobile: "",
  visit_time_bn: "",
  off_day_bn: "",
  followup_text_bn: "",
  clinic_tagline_en: "",
  clinic_tagline_bn: "",
  show_doctor_in_footer: false,
  watermark: "none",
  watermark_url: null,
  logo_url: null,
  brand_color: "#315E7A",
  directory_profile_id: null,
  profile_source_name: null,
  profile_source_ref: null,
  profile_verified_at: null,
});

/** Extracts only columns belonging to `public.doctor_profiles` so PostgREST upserts never reject snapshot extras. */
export function pickDoctorProfilePayload(doc: DoctorProfile) {
  return {
    user_id: doc.user_id,
    practice_mode: doc.practice_mode === "personal" ? "personal" : "clinic",
    pad_design: doc.pad_design ?? "classic",
    doctor_description_en: doc.doctor_description_en ?? "",
    doctor_description_bn: doc.doctor_description_bn ?? "",
    show_generic_manufacturer: doc.show_generic_manufacturer ?? true,
    bn_font: doc.bn_font || "solaiman-lipi",
    en_font: doc.en_font || "georgia",
    name_en: doc.name_en ?? "",
    name_bn: doc.name_bn ?? "",
    degrees_en: doc.degrees_en ?? "",
    degrees_bn: doc.degrees_bn ?? "",
    specialty_en: doc.specialty_en ?? "",
    specialty_bn: doc.specialty_bn ?? "",
    hospital_en: doc.hospital_en ?? "",
    hospital_bn: doc.hospital_bn ?? "",
    bmdc_no: doc.bmdc_no ?? "",
    chamber_name_bn: doc.chamber_name_bn ?? "",
    chamber_address_bn: doc.chamber_address_bn ?? "",
    clinic_name_en: doc.clinic_name_en ?? "",
    clinic_address_en: doc.clinic_address_en ?? "",
    clinic_email: doc.clinic_email ?? "",
    clinic_website: doc.clinic_website ?? "",
    appointment_phone: doc.appointment_phone ?? "",
    footer_note_bn: doc.footer_note_bn ?? "",
    chamber_mobile: doc.chamber_mobile ?? "",
    visit_time_bn: doc.visit_time_bn ?? "",
    off_day_bn: doc.off_day_bn ?? "",
    followup_text_bn: doc.followup_text_bn || "দিন পর ব্যবস্থাপত্র সহ দেখা করবেন",
    clinic_tagline_en: doc.clinic_tagline_en ?? "",
    clinic_tagline_bn: doc.clinic_tagline_bn ?? "",
    show_doctor_in_footer: Boolean(doc.show_doctor_in_footer),
    chamber2_name_bn: doc.chamber2_name_bn ?? "",
    chamber2_address_bn: doc.chamber2_address_bn ?? "",
    chamber2_mobile: doc.chamber2_mobile ?? "",
    chamber2_visit_time_bn: doc.chamber2_visit_time_bn ?? "",
    watermark: doc.watermark || "none",
    watermark_url: doc.watermark_url ?? null,
    logo_url: doc.logo_url ?? null,
    brand_color: /^#[0-9a-f]{6}$/i.test(doc.brand_color ?? "") ? doc.brand_color! : "#315E7A",
    directory_profile_id: doc.directory_profile_id ?? null,
    profile_source_name: doc.profile_source_name ?? null,
    profile_source_ref: doc.profile_source_ref ?? null,
    profile_verified_at: doc.profile_verified_at ?? null,
  };
}

export async function loadTemplates(): Promise<ProfileTemplate[]> {
  const { data, error } = await supabase
    .from("doctor_profile_templates")
    .select("*")
    .order("created_at");
  if (error) throw new Error(error.message);
  return (data ?? []) as ProfileTemplate[];
}

export async function loadActiveTemplate(): Promise<ProfileTemplate | null> {
  const templates = await loadTemplates();
  return templates.find((t) => t.is_active) ?? templates[0] ?? null;
}

export async function activateTemplate(template: ProfileTemplate) {
  const { error } = await supabase.rpc("activate_profile_template", {
    _template_id: template.id,
  });
  if (error) throw new Error(error.message);
}

/**
 * Merges a server doctor profile over a local copy without letting blank server
 * strings or the placeholder "New profile" name overwrite populated fields.
 */
export function mergeDoctorProfile(
  local: Partial<DoctorProfile>,
  remote: Partial<DoctorProfile>,
  userId: string,
): DoctorProfile {
  const merged: Record<string, unknown> = { ...local };
  for (const [key, value] of Object.entries(remote)) {
    if (value === undefined || value === null) continue;
    if (typeof value === "string") {
      if (!value.trim()) continue;
      if (
        key === "name_en" &&
        value.trim() === "New profile" &&
        typeof local.name_en === "string" &&
        local.name_en.trim() &&
        local.name_en.trim() !== "New profile"
      ) {
        continue;
      }
    }
    merged[key] = value;
  }
  merged.user_id = local.user_id ?? userId;
  return merged as DoctorProfile;
}

/**
 * `displayName` labels the profile in the switcher only; the doctor's name inside
 * `data` is what prints on the pad, so a label such as "… (copy)" never reaches paper.
 */
export async function createTemplate(
  from: Partial<DoctorProfile>,
  userId: string,
  displayName?: string,
) {
  const { data, error } = await supabase
    .from("doctor_profile_templates")
    .insert({
      user_id: userId,
      display_name: displayName?.trim() || from.name_en?.trim() || "New profile",
      is_active: false,
      data: from,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as ProfileTemplate;
}

export async function deleteTemplate(id: string) {
  const { error } = await supabase.from("doctor_profile_templates").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

/** Fallback when no template exists yet: the legacy single-profile row. */
export async function loadLegacyProfile(): Promise<DoctorProfile | null> {
  const { data } = await supabase.from("doctor_profiles").select("*").maybeSingle();
  return (data as DoctorProfile) ?? null;
}
