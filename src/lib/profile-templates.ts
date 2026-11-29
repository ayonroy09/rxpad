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
  brand_color: "#315E7A",
  directory_profile_id: null,
  profile_source_name: null,
  profile_source_ref: null,
  profile_verified_at: null,
});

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

async function clearActive(userId: string) {
  await supabase
    .from("doctor_profile_templates")
    .update({ is_active: false })
    .eq("user_id", userId)
    .eq("is_active", true);
}

export async function activateTemplate(template: ProfileTemplate) {
  await clearActive(template.user_id);
  const { error } = await supabase
    .from("doctor_profile_templates")
    .update({ is_active: true })
    .eq("id", template.id);
  if (error) throw new Error(error.message);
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
  const { error } = await supabase
    .from("doctor_profile_templates")
    .delete()
    .eq("id", id);
  if (error) throw new Error(error.message);
}

/** Fallback when no template exists yet: the legacy single-profile row. */
export async function loadLegacyProfile(): Promise<DoctorProfile | null> {
  const { data } = await supabase.from("doctor_profiles").select("*").maybeSingle();
  return (data as DoctorProfile) ?? null;
}
