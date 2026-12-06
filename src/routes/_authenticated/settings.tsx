import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  PAD_DESIGNS,
  type DoctorProfile,
  type PadDesign,
  type PracticeMode,
  type ProviderDirectoryItem,
} from "@/lib/rx-types";
import { toast } from "sonner";
import { Save, Check, ShieldCheck, Plus, Trash2 } from "lucide-react";
import { RxWatermark, WATERMARK_OPTIONS, type WatermarkVariant } from "@/components/RxWatermark";
import { ProviderDirectorySearch } from "@/components/ProviderDirectorySearch";
import { LogoUploader } from "@/components/LogoUploader";
import { FontPicker } from "@/components/FontPicker";
import { PrescriptionPad } from "@/components/PrescriptionPad";
import { ScaledPadFrame } from "@/components/ScaledPadFrame";
import { WatermarkUploader } from "@/components/WatermarkUploader";
import { bengaliFieldsForDoctor } from "@/lib/bengali-apply";
import {
  loadTemplates,
  activateTemplate,
  createTemplate,
  deleteTemplate,
  loadLegacyProfile,
  blankProfile,
  pickDoctorProfilePayload,
  type ProfileTemplate,
} from "@/lib/profile-templates";

export const Route = createFileRoute("/_authenticated/settings")({
  component: SettingsPage,
});

function SettingsPage() {
  const [doc, setDoc] = useState<DoctorProfile | null>(null);
  const [templates, setTemplates] = useState<ProfileTemplate[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const refreshTemplates = async () => {
    const list = await loadTemplates();
    setTemplates(list);
    const active = list.find((t) => t.is_active) ?? list[0] ?? null;
    setActiveId(active?.id ?? null);
    return active;
  };

  useEffect(() => {
    (async () => {
      const active = await refreshTemplates();
      if (active) {
        setDoc({ ...blankProfile(), ...(active.data as DoctorProfile), user_id: active.user_id });
      } else {
        const legacy = await loadLegacyProfile();
        if (legacy) setDoc(legacy);
      }
    })();
  }, []);

  const switchTemplate = async (t: ProfileTemplate) => {
    try {
      await activateTemplate(t);
      const next = { ...blankProfile(), ...(t.data as DoctorProfile), user_id: t.user_id };
      setActiveId(t.id);
      setDoc(next);
      setTemplates((list) => list.map((x) => ({ ...x, is_active: x.id === t.id })));
      toast.success(`Switched to “${t.display_name}”`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not switch profile");
    }
  };

  const addTemplate = async () => {
    if (!doc) return;
    const { user_id, ...fields } = doc;
    const created = await createTemplate(
      { ...fields },
      user_id,
      `${doc.name_en.trim() || "Untitled"} (copy)`,
    );
    await refreshTemplates();
    await switchTemplate(created);
  };

  const addBlankTemplate = async () => {
    if (!doc) return;
    const created = await createTemplate(blankProfile(), doc.user_id);
    await refreshTemplates();
    await switchTemplate(created);
  };

  const removeTemplate = async (t: ProfileTemplate) => {
    if (templates.length <= 1) {
      toast.error("Keep at least one profile");
      return;
    }
    await deleteTemplate(t.id);
    const wasActive = t.id === activeId;
    const active = await refreshTemplates();
    if (wasActive && active) {
      setDoc({ ...blankProfile(), ...(active.data as DoctorProfile), user_id: active.user_id });
    }
    toast.success(`Deleted “${t.display_name}”`);
  };

  const set = (k: keyof DoctorProfile, v: string | boolean | null) =>
    setDoc((d) => (d ? { ...d, [k]: v } : d));

  const applyDirectoryProfile = async (profile: ProviderDirectoryItem) => {
    setDoc((current) => {
      if (!current) return current;
      const provenance = {
        directory_profile_id: profile.id,
        profile_source_name: profile.source_name,
        profile_source_ref: profile.source_ref,
        profile_verified_at: profile.verified_at,
      };
      if (profile.entity_type === "doctor") {
        return {
          ...current,
          ...provenance,
          name_en: profile.display_name_en || current.name_en,
          name_bn: profile.display_name_bn || current.name_bn,
          degrees_en: profile.qualifications_en || current.degrees_en,
          degrees_bn: profile.qualifications_bn || current.degrees_bn,
          specialty_en: profile.specialty_en || current.specialty_en,
          specialty_bn: profile.specialty_bn || current.specialty_bn,
          hospital_en: profile.hospital_en || current.hospital_en,
          hospital_bn: profile.hospital_bn || current.hospital_bn,
          bmdc_no: profile.bmdc_no || current.bmdc_no,
          // The chamber the doctor practises at also sets up the footer.
          clinic_name_en: profile.chamber_en || current.clinic_name_en,
          clinic_address_en: profile.address_en || current.clinic_address_en,
          show_doctor_in_footer: false,
        };
      }
      return {
        ...current,
        ...provenance,
        clinic_name_en: profile.display_name_en || current.clinic_name_en,
        chamber_name_bn:
          profile.display_name_bn || current.chamber_name_bn || profile.display_name_en,
        clinic_address_en: profile.address_en || current.clinic_address_en,
        chamber_address_bn: profile.address_bn || current.chamber_address_bn,
        chamber_mobile: profile.mobile || current.chamber_mobile,
        appointment_phone: profile.mobile || current.appointment_phone,
        clinic_email: profile.email || current.clinic_email,
        clinic_website: profile.website || current.clinic_website,
        logo_url: profile.logo_url || current.logo_url,
        // A clinic never prints alone — the practising doctor stays on the pad.
        show_doctor_in_footer: false,
        name_en: current.name_en || profile.doctor_names?.[0] || "",
      };
    });
    toast.success(
      `${profile.entity_type === "doctor" ? "Doctor" : "Clinic"} details applied — review and save`,
    );

    if (profile.entity_type !== "doctor") return;
    setDoc((current) => {
      if (!current || current.directory_profile_id !== profile.id) return current;
      return { ...current, ...bengaliFieldsForDoctor(current, profile) };
    });
    const hasBangla = Boolean(
      (profile.display_name_bn || "").trim() ||
      (profile.qualifications_bn || "").trim() ||
      (profile.specialty_bn || "").trim(),
    );
    if (!hasBangla) {
      toast.message("This doctor has no Bangla in the directory", {
        description: "Type the Bangla by hand — machine translation wrote nonsense.",
      });
    }
  };

  const save = async () => {
    if (!doc) return;
    if (!doc.name_en.trim() && !doc.name_bn.trim()) {
      toast.error("Doctor name is required");
      return;
    }
    setSaving(true);
    const payload = pickDoctorProfilePayload(doc);
    const { error } = await supabase
      .from("doctor_profiles")
      .upsert(payload, { onConflict: "user_id" });
    let templateError: string | null = null;
    if (activeId) {
      const template = templates.find((t) => t.id === activeId);
      if (template) {
        const { error: terr } = await supabase
          .from("doctor_profile_templates")
          .update({
            data: payload,
            display_name: doc.name_en.trim() || doc.name_bn.trim() || template.display_name,
          })
          .eq("id", activeId);
        templateError = terr?.message ?? null;
      }
    }
    setSaving(false);
    if (error || templateError) toast.error(error?.message || templateError);
    else toast.success("Header & layout saved");
  };

  if (!doc) return <div className="p-10 text-center text-muted-foreground">Loading…</div>;

  return (
    <div className="mx-auto max-w-[1480px] px-4 py-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Prescription identity & branding</h1>
          <p className="text-sm text-muted-foreground">
            Import a profile, confirm it, then fine-tune the live prescription pad.
          </p>
        </div>
        <button
          onClick={save}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          <Save className="h-4 w-4" /> {saving ? "Saving…" : "Save profile"}
        </button>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,700px)_minmax(620px,1fr)]">
        <div className="space-y-5">
          <Section title="Saved profiles">
            <p className="mb-3 text-xs text-muted-foreground">
              Keep a profile per doctor or clinic. The active one prints on new prescriptions; old
              prescriptions keep the header they were saved with.
            </p>
            <ul className="space-y-2" aria-label="Saved profiles">
              {templates.map((t) => (
                <li
                  key={t.id}
                  className={`flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-sm ${
                    t.id === activeId ? "border-primary bg-primary/5" : ""
                  }`}
                >
                  <span className="min-w-0 flex-1 truncate font-medium">{t.display_name}</span>
                  {t.id === activeId ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                      <Check className="h-3.5 w-3.5" /> Active
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => switchTemplate(t)}
                      className="rounded-md border px-2.5 py-1 text-xs font-medium hover:bg-muted"
                    >
                      Use this
                    </button>
                  )}
                  {templates.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => removeTemplate(t)}
                      aria-label={`Delete ${t.display_name}`}
                      className="rounded-md px-2 py-1 text-xs text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={addTemplate}
                className="inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm font-medium hover:bg-muted"
              >
                <Plus className="h-4 w-4" /> Add profile (copy of current)
              </button>
              <button
                type="button"
                onClick={addBlankTemplate}
                className="inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm font-medium hover:bg-muted"
              >
                <Plus className="h-4 w-4" /> Add blank profile
              </button>
            </div>
          </Section>
          <Section title="Instant directory setup">
            <p className="mb-3 text-xs text-muted-foreground">
              Search your approved internal directory and review the source before applying anything
              to the pad.
            </p>
            <ProviderDirectorySearch onApply={applyDirectoryProfile} />
            {doc.profile_source_name ? (
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md border border-emerald-600/25 bg-emerald-600/5 px-3 py-2 text-xs">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                <span>Imported from {doc.profile_source_name}</span>
                {doc.profile_verified_at ? (
                  <span className="text-muted-foreground">
                    · source checked {new Date(doc.profile_verified_at).toLocaleDateString("en-GB")}
                  </span>
                ) : (
                  <span className="text-amber-700">· not source-verified</span>
                )}
                {doc.profile_source_ref && /^https?:\/\//i.test(doc.profile_source_ref) ? (
                  <a
                    href={doc.profile_source_ref}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-auto text-primary hover:underline"
                  >
                    View source
                  </a>
                ) : null}
              </div>
            ) : null}
          </Section>

          <Section title="Pad layout, chamber type & medicine display">
            <div className="space-y-4">
              <div>
                <div className="text-xs font-medium text-muted-foreground mb-1.5">
                  Chamber setup
                </div>
                <div className="grid sm:grid-cols-2 gap-2">
                  {(
                    [
                      {
                        id: "clinic" as PracticeMode,
                        title: "Hospital / Clinic Chamber",
                        desc: "Shows third-party hospital or diagnostic branding, logo & tagline.",
                      },
                      {
                        id: "personal" as PracticeMode,
                        title: "Personal Chamber (Independent)",
                        desc: "No third-party clinic branding. Focuses on doctor description & personal chamber.",
                      },
                    ] as const
                  ).map((mode) => {
                    const active = (doc.practice_mode ?? "clinic") === mode.id;
                    return (
                      <button
                        type="button"
                        key={mode.id}
                        onClick={() => set("practice_mode", mode.id)}
                        className={`rounded-md border p-3 text-left transition ${
                          active
                            ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                            : "hover:bg-muted/50"
                        }`}
                      >
                        <div className="text-sm font-semibold">{mode.title}</div>
                        <div className="text-xs text-muted-foreground mt-0.5">{mode.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-muted-foreground mb-1.5">
                  Prescription pad design (updates preview live)
                </div>
                <div className="grid sm:grid-cols-2 gap-2">
                  {PAD_DESIGNS.map((design) => {
                    const active = (doc.pad_design ?? "classic") === design.id;
                    return (
                      <button
                        type="button"
                        key={design.id}
                        onClick={() => set("pad_design", design.id as PadDesign)}
                        className={`rounded-md border p-2.5 text-left transition ${
                          active
                            ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                            : "hover:bg-muted/50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold">{design.name}</span>
                          {active ? <Check className="h-3.5 w-3.5 text-primary" /> : null}
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5">{design.tagline}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-md border bg-muted/30 px-3 py-2.5">
                <div>
                  <div className="text-sm font-medium">Show generic &amp; manufacturer names</div>
                  <div className="text-xs text-muted-foreground">
                    Prints generic compound and pharmaceutical company below each brand name on
                    paper.
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={doc.show_generic_manufacturer !== false}
                  onClick={() =>
                    set("show_generic_manufacturer", doc.show_generic_manufacturer === false)
                  }
                  className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                    doc.show_generic_manufacturer !== false
                      ? "bg-primary text-primary-foreground"
                      : "border bg-background text-muted-foreground"
                  }`}
                >
                  {doc.show_generic_manufacturer !== false ? "ON" : "OFF"}
                </button>
              </div>

              <div className="border-t pt-3">
                <FontPicker
                  bnFont={doc.bn_font}
                  enFont={doc.en_font}
                  onChangeBn={(id) => set("bn_font", id)}
                  onChangeEn={(id) => set("en_font", id)}
                />
              </div>
            </div>
          </Section>

          <Section title="Doctor identity">
            <Two>
              <Field label="Name — English">
                <input
                  value={doc.name_en}
                  onChange={(e) => set("name_en", e.target.value)}
                  className={inp}
                />
              </Field>
              <Field label="Name — Bangla">
                <input
                  value={doc.name_bn}
                  onChange={(e) => set("name_bn", e.target.value)}
                  className={`${inp} font-bn`}
                />
              </Field>
            </Two>
            <Two className="mt-3">
              <Field label="Qualifications — English">
                <textarea
                  rows={3}
                  value={doc.degrees_en}
                  onChange={(e) => set("degrees_en", e.target.value)}
                  className={inp}
                />
              </Field>
              <Field label="Qualifications — Bangla">
                <textarea
                  rows={3}
                  value={doc.degrees_bn}
                  onChange={(e) => set("degrees_bn", e.target.value)}
                  className={`${inp} font-bn`}
                />
              </Field>
            </Two>
            <Two className="mt-3">
              <Field label="Specialty — English">
                <input
                  value={doc.specialty_en}
                  onChange={(e) => set("specialty_en", e.target.value)}
                  className={inp}
                />
              </Field>
              <Field label="Specialty — Bangla">
                <input
                  value={doc.specialty_bn}
                  onChange={(e) => set("specialty_bn", e.target.value)}
                  className={`${inp} font-bn`}
                />
              </Field>
            </Two>
            <Two className="mt-3">
              <Field label="Hospital — English">
                <input
                  value={doc.hospital_en}
                  onChange={(e) => set("hospital_en", e.target.value)}
                  className={inp}
                />
              </Field>
              <Field label="Hospital — Bangla">
                <input
                  value={doc.hospital_bn}
                  onChange={(e) => set("hospital_bn", e.target.value)}
                  className={`${inp} font-bn`}
                />
              </Field>
            </Two>
            <Field label="BMDC registration number" className="mt-3">
              <input
                value={doc.bmdc_no}
                onChange={(e) => set("bmdc_no", e.target.value)}
                className={inp}
              />
            </Field>
            <Two className="mt-3">
              <Field label="Personal description / chamber bio — English (optional)">
                <textarea
                  rows={2}
                  value={doc.doctor_description_en ?? ""}
                  onChange={(e) => set("doctor_description_en", e.target.value)}
                  className={inp}
                  placeholder="e.g. Trained in medicine, gynecology & pediatrics"
                />
              </Field>
              <Field label="Personal description / chamber bio — Bangla (optional)">
                <textarea
                  rows={2}
                  value={doc.doctor_description_bn ?? ""}
                  onChange={(e) => set("doctor_description_bn", e.target.value)}
                  className={`${inp} font-bn`}
                  placeholder="যেমন: মেডিসিন, গাইনী ও শিশু রোগে অভিজ্ঞ"
                />
              </Field>
            </Two>
          </Section>

          <Section
            title={
              doc.practice_mode === "personal" ? "Personal emblem & accent colour" : "Clinic brand"
            }
          >
            <LogoUploader value={doc.logo_url} onChange={(url) => set("logo_url", url)} />
            {doc.practice_mode === "personal" ? (
              <p className="mt-2 text-xs text-muted-foreground">
                Personal Chamber mode hides third-party clinic names and default clinic logos. Leave
                logo empty to print a clean doctor header or specialty badge.
              </p>
            ) : null}
            <Two className="mt-4">
              {doc.practice_mode !== "personal" ? (
                <Field label="Clinic name — English">
                  <input
                    value={doc.clinic_name_en ?? ""}
                    onChange={(e) => set("clinic_name_en", e.target.value)}
                    className={inp}
                  />
                </Field>
              ) : null}
              <Field
                label={
                  doc.practice_mode === "personal"
                    ? 'Chamber label (optional — prints "চেম্বারঃ" if blank)'
                    : "Clinic name — Bangla"
                }
              >
                <input
                  value={doc.chamber_name_bn}
                  onChange={(e) => set("chamber_name_bn", e.target.value)}
                  className={`${inp} font-bn`}
                  placeholder={doc.practice_mode === "personal" ? "চেম্বারঃ" : ""}
                />
              </Field>
            </Two>
            <Two className="mt-3">
              {doc.practice_mode !== "personal" ? (
                <Field label="Address — English">
                  <textarea
                    rows={2}
                    value={doc.clinic_address_en ?? ""}
                    onChange={(e) => set("clinic_address_en", e.target.value)}
                    className={inp}
                  />
                </Field>
              ) : null}
              <Field label="Chamber address — Bangla">
                <textarea
                  rows={2}
                  value={doc.chamber_address_bn}
                  onChange={(e) => set("chamber_address_bn", e.target.value)}
                  className={`${inp} font-bn`}
                />
              </Field>
            </Two>
            <div className="mt-3 grid grid-cols-[auto_1fr] items-end gap-3">
              <Field label="Brand color">
                <input
                  type="color"
                  value={doc.brand_color || "#315E7A"}
                  onChange={(e) => set("brand_color", e.target.value.toUpperCase())}
                  className="h-10 w-16 cursor-pointer rounded-md border bg-background p-1"
                />
              </Field>
              <Field label="Hex color">
                <input
                  value={doc.brand_color || "#315E7A"}
                  onChange={(e) => set("brand_color", e.target.value)}
                  className={inp}
                  placeholder="#315E7A"
                />
              </Field>
            </div>
          </Section>

          <Section title="Dynamic footer">
            <Two>
              <Field label="Chamber phone">
                <input
                  value={doc.chamber_mobile}
                  onChange={(e) => set("chamber_mobile", e.target.value)}
                  className={inp}
                />
              </Field>
              <Field label="Appointment / serial phone">
                <input
                  value={doc.appointment_phone ?? ""}
                  onChange={(e) => set("appointment_phone", e.target.value)}
                  className={inp}
                />
              </Field>
            </Two>
            {doc.practice_mode !== "personal" ? (
              <>
                <Two className="mt-3">
                  <Field label="Email">
                    <input
                      type="email"
                      value={doc.clinic_email ?? ""}
                      onChange={(e) => set("clinic_email", e.target.value)}
                      className={inp}
                    />
                  </Field>
                  <Field label="Website">
                    <input
                      value={doc.clinic_website ?? ""}
                      onChange={(e) => set("clinic_website", e.target.value)}
                      className={inp}
                      placeholder="https://…"
                    />
                  </Field>
                </Two>
              </>
            ) : null}
            <Two className="mt-3">
              <Field label="Patient hours (Bangla)">
                <input
                  value={doc.visit_time_bn}
                  onChange={(e) => set("visit_time_bn", e.target.value)}
                  className={`${inp} font-bn`}
                />
              </Field>
              <Field label="Closed / off day (Bangla)">
                <input
                  value={doc.off_day_bn}
                  onChange={(e) => set("off_day_bn", e.target.value)}
                  className={`${inp} font-bn`}
                />
              </Field>
            </Two>
            <Field
              label="Rx bottom instruction note (Bangla — prints inside prescription above follow-up)"
              className="mt-3"
            >
              <input
                value={doc.footer_note_bn ?? ""}
                onChange={(e) => set("footer_note_bn", e.target.value)}
                className={`${inp} font-bn`}
                placeholder="পূর্বের সকল পরীক্ষা-নিরীক্ষার কাগজপত্র ও প্রেসক্রিপশন সাথে আনবেন।"
              />
            </Field>
            {doc.practice_mode !== "personal" ? (
              <Two className="mt-3">
                <Field label="Clinic tagline (Bangla)">
                  <input
                    value={doc.clinic_tagline_bn ?? ""}
                    onChange={(e) => set("clinic_tagline_bn", e.target.value)}
                    className={`${inp} font-bn`}
                    placeholder="আধুনিক রোগ নির্ণয় কেন্দ্র"
                  />
                </Field>
                <Field label="Clinic tagline (English)">
                  <input
                    value={doc.clinic_tagline_en ?? ""}
                    onChange={(e) => set("clinic_tagline_en", e.target.value)}
                    className={inp}
                    placeholder="Modern diagnostic care"
                  />
                </Field>
              </Two>
            ) : null}
            <Two className="mt-3">
              <Field label="Second chamber name (Bangla)">
                <input
                  value={doc.chamber2_name_bn ?? ""}
                  onChange={(e) => set("chamber2_name_bn", e.target.value)}
                  className={`${inp} font-bn`}
                />
              </Field>
              <Field label="Second chamber address (Bangla)">
                <input
                  value={doc.chamber2_address_bn ?? ""}
                  onChange={(e) => set("chamber2_address_bn", e.target.value)}
                  className={`${inp} font-bn`}
                />
              </Field>
            </Two>
            <Two className="mt-3">
              <Field label="Second chamber hours (Bangla)">
                <input
                  value={doc.chamber2_visit_time_bn ?? ""}
                  onChange={(e) => set("chamber2_visit_time_bn", e.target.value)}
                  className={`${inp} font-bn`}
                />
              </Field>
              <Field label="Second chamber phone">
                <input
                  value={doc.chamber2_mobile ?? ""}
                  onChange={(e) => set("chamber2_mobile", e.target.value)}
                  className={inp}
                />
              </Field>
            </Two>
            <Field label="Follow-up sentence after ‘পরবর্তী ___’" className="mt-3">
              <input
                value={doc.followup_text_bn}
                onChange={(e) => set("followup_text_bn", e.target.value)}
                className={`${inp} font-bn`}
              />
            </Field>
          </Section>

          <Section title="Prescription watermark">
            <p className="mb-3 text-xs text-muted-foreground">
              A faint medical icon behind the prescription body.
            </p>
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
              {WATERMARK_OPTIONS.map((opt) => {
                const selected = (doc.watermark ?? "none") === opt.value;
                return (
                  <button
                    type="button"
                    key={opt.value}
                    onClick={() => set("watermark", opt.value)}
                    className={`relative flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border bg-card p-3 transition hover:border-primary ${selected ? "border-primary ring-2 ring-primary/30" : ""}`}
                  >
                    <div className="relative w-full flex-1">
                      {opt.value === "none" ? (
                        <div className="absolute inset-0 flex items-center justify-center text-xs text-muted-foreground">
                          No watermark
                        </div>
                      ) : (
                        <RxWatermark
                          variant={opt.value as WatermarkVariant}
                          size={70}
                          opacity={0.55}
                        />
                      )}
                    </div>
                    <span className="text-[11px] text-muted-foreground">{opt.label}</span>
                    {selected ? (
                      <span className="absolute right-1.5 top-1.5 rounded-full bg-primary p-0.5 text-primary-foreground">
                        <Check className="h-3 w-3" />
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
            <WatermarkUploader
              value={doc.watermark_url}
              onChange={(url) => {
                set("watermark_url", url);
                set("watermark", url ? "custom" : "none");
              }}
            />
          </Section>
        </div>

        <div className="sticky top-20 hidden xl:block">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">Live A4 preview</h2>
              <p className="text-xs text-muted-foreground">
                Unsaved changes appear here instantly.
              </p>
            </div>
          </div>
          <ScaledPadFrame maxScale={0.78} className="rounded-lg border bg-muted/40 p-2">
            <PrescriptionPad doctor={doc} rx={previewRx} />
          </ScaledPadFrame>
        </div>
      </div>
    </div>
  );
}

const previewRx = {
  patient_name: "Demo Patient",
  patient_id: "DEMO001",
  age: "35",
  sex: "M",
  mobile: "01XXXXXXXXX",
  weight: "65 kg",
  visit_date: new Date().toISOString().slice(0, 10),
  cc: "Preview only",
  medicines: [
    {
      name: "Brand name",
      generic_name: "Generic name",
      manufacturer: "Manufacturer",
      dosage_form: "Tablet",
      strength: "500 mg",
      dose: "১+০+১ টি",
      instruction: "খাওয়ার পরে",
      duration: "৭ দিন",
    },
  ],
  followup_days: "৭",
};

const inp =
  "w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring";
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <h3 className="mb-3 text-sm font-semibold text-foreground">{title}</h3>
      {children}
    </div>
  );
}
function Two({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={`grid sm:grid-cols-2 gap-3 ${className ?? ""}`}>{children}</div>;
}
function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className ?? ""}`}>
      <span className="block text-xs font-medium mb-1 text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
