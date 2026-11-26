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

export async function createTemplate(from: Partial<DoctorProfile>, userId: string) {
  const { data, error } = await supabase
    .from("doctor_profile_templates")
    .insert({
      user_id: userId,
      display_name: from.name_en?.trim() || "New profile",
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
