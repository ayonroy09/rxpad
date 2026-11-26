import {
  loadClinic,
  loadDoctors,
  loadActiveDoctorId,
  saveClinic,
  saveDoctor,
  saveActiveDoctorId,
  type ClinicProfile,
  type DoctorProfile,
} from "./profile";
import { supabase } from "./supabase";

/**
 * Two-way template sync between this device's local profile and the
 * doctor_profiles row the website edits (same Supabase project). After a
 * master sign-in: if the server row is empty, the phone's template is pushed
 * up; if the server has content, it is pulled down (the website is the
 * admin's editing surface, so it wins).
 */

interface DbProfile {
  user_id: string;
  name_en: string | null;
  name_bn: string | null;
  degrees_en: string | null;
  degrees_bn: string | null;
  specialty_en: string | null;
  specialty_bn: string | null;
  hospital_en: string | null;
  hospital_bn: string | null;
  bmdc_no: string | null;
  clinic_name_en: string | null;
  clinic_address_en: string | null;
  clinic_email: string | null;
  clinic_website: string | null;
  appointment_phone: string | null;
  clinic_tagline_bn: string | null;
  visit_time_bn: string | null;
  off_day_bn: string | null;
  footer_note_bn: string | null;
  brand_color: string | null;
  logo_url: string | null;
  updated_at: string | null;
}

function hasText(...values: (string | null | undefined)[]) {
  return values.some((v) => Boolean(v && v.trim()));
}

function dbToLocal(row: DbProfile, activeDoctorId?: string) {
  const clinic: ClinicProfile = {
    name: row.clinic_name_en ?? "",
    address: row.clinic_address_en ?? "",
    phone: "",
    email: row.clinic_email ?? "",
    website: row.clinic_website ?? "",
    taglineBn: row.clinic_tagline_bn ?? "",
    appointmentPhone: row.appointment_phone ?? "",
    visitTimeBn: row.visit_time_bn ?? "",
    offDayBn: row.off_day_bn ?? "",
    footerNoteBn: row.footer_note_bn ?? "",
    brandColor: row.brand_color ?? "#315E7A",
    logoDataUrl: row.logo_url ?? undefined,
    logoProcessed: row.logo_url ?? undefined,
  };
  const doctor: DoctorProfile = {
    id: activeDoctorId ?? `doc-${row.user_id.slice(0, 8)}`,
    name: row.name_en ?? "",
    nameBn: row.name_bn ?? "",
    degrees: row.degrees_en ?? "",
    degreesBn: row.degrees_bn ?? "",
    specialty: row.specialty_en ?? "",
    specialtyBn: row.specialty_bn ?? "",
    hospitalEn: row.hospital_en ?? "",
    hospitalBn: row.hospital_bn ?? "",
    bmdc: row.bmdc_no ?? "",
  };
  return { clinic, doctor };
}

function localToDb(clinic: ClinicProfile, doctor: DoctorProfile) {
  return {
    name_en: doctor.name ?? "",
    name_bn: doctor.nameBn ?? "",
    degrees_en: doctor.degrees ?? "",
    degrees_bn: doctor.degreesBn ?? "",
    specialty_en: doctor.specialty ?? "",
    specialty_bn: doctor.specialtyBn ?? "",
    hospital_en: doctor.hospitalEn ?? "",
    hospital_bn: doctor.hospitalBn ?? "",
    bmdc_no: doctor.bmdc ?? "",
    clinic_name_en: clinic.name ?? "",
    clinic_address_en: clinic.address ?? "",
    clinic_email: clinic.email ?? "",
    clinic_website: clinic.website ?? "",
    appointment_phone: clinic.appointmentPhone ?? "",
    clinic_tagline_bn: clinic.taglineBn ?? "",
    visit_time_bn: clinic.visitTimeBn ?? "",
    off_day_bn: clinic.offDayBn ?? "",
    footer_note_bn: clinic.footerNoteBn ?? "",
    brand_color: clinic.brandColor ?? "#315E7A",
    logo_url: clinic.logoProcessed ?? clinic.logoDataUrl ?? null,
    updated_at: new Date().toISOString(),
  };
}

export type SyncResult = "pushed" | "pulled" | "none" | "offline";

/**
 * Runs after master sign-in (and session restore). Best effort — any failure
 * keeps the local template untouched and returns "offline".
 */
export async function syncProfileWithServer(): Promise<SyncResult> {
  if (!supabase) return "offline";
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return "offline";
    const { data: row } = await supabase
      .from("doctor_profiles")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle();

    const clinic = loadClinic();
    const doctors = loadDoctors();
    const activeId = loadActiveDoctorId();
    const doctor = doctors.find((d) => d.id === activeId) ?? doctors[0];
    const localContent = Boolean(
      (clinic && hasText(clinic.name, clinic.address, clinic.logoProcessed)) ||
        (doctor && hasText(doctor.name)),
    );

    const dbRow = (row ?? null) as DbProfile | null;
    const dbContent = dbRow
      ? hasText(dbRow.name_en, dbRow.clinic_name_en, dbRow.logo_url, dbRow.bmdc_no)
      : false;

    if (dbContent && dbRow) {
      const { clinic: c, doctor: d } = dbToLocal(dbRow, activeId ?? doctor?.id);
      saveClinic(c);
      saveDoctor(d);
      if (!activeId) saveActiveDoctorId(d.id);
      return "pulled";
    }
    if (!dbContent && localContent && clinic && doctor) {
      const sb = supabase as unknown as {
        from: (t: string) => {
          update: (v: unknown) => {
            eq: (c: string, v: string) => PromiseLike<{ error: { message: string } | null }>;
          };
          insert: (v: unknown) => PromiseLike<{ error: { message: string } | null }>;
        };
      };
      const payload = localToDb(clinic, doctor);
      const result = dbRow
        ? sb.from("doctor_profiles").update(payload).eq("user_id", user.id)
        : sb.from("doctor_profiles").insert({ ...payload, user_id: user.id });
      const { error } = await result;
      if (error) return "offline";
      return "pushed";
    }
    return "none";
  } catch {
    return "offline";
  }
}
