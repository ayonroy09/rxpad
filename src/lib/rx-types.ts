export type Medicine = {
  catalog_id?: string;
  name: string;
  generic_name?: string;
  manufacturer?: string;
  dosage_form?: string;
  strength?: string;
  dose?: string; // e.g. 1+0+1
  duration?: string; // e.g. 7 days
  instruction?: string; // e.g. before meal
};

export type MedicineCatalogItem = {
  id: string;
  brand_name: string;
  generic_name: string;
  strength: string;
  dosage_form: string;
  manufacturer: string;
  source_name: string;
};

export type PracticeMode = "clinic" | "personal";

export type PadDesign =
  "classic" | "bilingual-badge" | "clean-split" | "modern-banner" | "clinical-table";

export const PAD_DESIGNS: {
  id: PadDesign;
  name: string;
  tagline: string;
}[] = [
  {
    id: "classic",
    name: "Classic Original (Proprietary)",
    tagline:
      "Signature dual-language bordered letterhead, slate sidebar & boxed appointment footer.",
  },
  {
    id: "bilingual-badge",
    name: "Specialist + Center Badge",
    tagline: "Clean dual-language header with a bordered specialty pill box in the center.",
  },
  {
    id: "clean-split",
    name: "Minimalist Split + Pill Footer",
    tagline: "Tinted top header with crisp rules and two compact chamber & schedule pills.",
  },
  {
    id: "modern-banner",
    name: "Modern Specialist Ribbon",
    tagline: "Accent top strip, full-width specialty ribbon & dotted leader lines in Rx.",
  },
  {
    id: "clinical-table",
    name: "Ruled Dose Grid",
    tagline: "Structured table layout with Morning / Noon / Night columns for medicine doses.",
  },
];

export type DoctorProfile = {
  user_id: string;
  practice_mode?: PracticeMode;
  pad_design?: PadDesign;
  doctor_description_en?: string;
  doctor_description_bn?: string;
  show_generic_manufacturer?: boolean;
  bn_font?: string;
  en_font?: string;
  name_en: string;
  name_bn: string;
  degrees_en: string;
  degrees_bn: string;
  specialty_en: string;
  specialty_bn: string;
  hospital_en: string;
  hospital_bn: string;
  bmdc_no: string;
  chamber_name_bn: string;
  chamber_address_bn: string;
  clinic_name_en: string;
  clinic_address_en: string;
  clinic_email: string;
  clinic_website: string;
  appointment_phone: string;
  footer_note_bn: string;
  chamber_mobile: string;
  visit_time_bn: string;
  off_day_bn: string;
  followup_text_bn: string;
  clinic_tagline_en?: string;
  clinic_tagline_bn?: string;
  show_doctor_in_footer?: boolean;
  chamber2_name_bn?: string;
  chamber2_address_bn?: string;
  chamber2_mobile?: string;
  chamber2_visit_time_bn?: string;
  watermark?: string;
  watermark_url?: string | null;
  logo_url?: string | null;
  brand_color?: string;
  directory_profile_id?: string | null;
  profile_source_name?: string | null;
  profile_source_ref?: string | null;
  profile_verified_at?: string | null;
};

export type ProviderDirectoryItem = {
  id: string;
  entity_type: "doctor" | "clinic";
  display_name_en: string;
  display_name_bn: string;
  qualifications_en: string;
  qualifications_bn: string;
  specialty_en: string;
  specialty_bn: string;
  hospital_en: string;
  hospital_bn: string;
  bmdc_no: string | null;
  address_en: string;
  address_bn: string;
  mobile: string;
  email: string;
  website: string;
  logo_url: string | null;
  source_name: string;
  source_ref: string;
  verified_at: string | null;
  chamber_en?: string;
  visit_time_en?: string;
  doctor_names?: string[];
};

export type Prescription = {
  id: string;
  user_id: string;
  patient_name: string;
  age: string | null;
  sex: string | null;
  mobile: string | null;
  weight: string | null;
  patient_id?: string | null;
  visit_date: string;
  cc: string | null;
  oe_notes: string | null;
  bp: string | null;
  pulse: string | null;
  temp: string | null;
  inv: string | null;
  diagnosis: string | null;
  drug_history: string | null;
  medicines: Medicine[];
  advice: string | null;
  followup_days: string | null;
  branding_snapshot?: DoctorProfile | null;
  created_at: string;
  updated_at: string;
  /** Device-stable key for sync (set by the database; see docs/SYNC.md). */
  client_id?: string;
  /** Set instead of hard-deleting, so the delete reaches every device. */
  deleted_at?: string | null;
};
