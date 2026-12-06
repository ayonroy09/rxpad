import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { PrescriptionPad, formatRxDate } from "@/components/PrescriptionPad";
import { ScaledPadFrame } from "@/components/ScaledPadFrame";
import { PatientPicker } from "@/components/PatientPicker";
import { MedicineSearch } from "@/components/MedicineSearch";
import { AdvicePicker } from "@/components/AdvicePicker";
import type { DoctorProfile, Medicine, Prescription } from "@/lib/rx-types";
import type { Json } from "@/integrations/supabase/types";
import { loadActiveTemplate } from "@/lib/profile-templates";
import { uid } from "@/lib/uid";
import { toast } from "sonner";
import { Plus, Trash2, Save, Printer, Repeat } from "lucide-react";
import { generatePatientId } from "@/lib/patient-id";

export const Route = createFileRoute("/_authenticated/new")({
  validateSearch: (
    s: Record<string, unknown>,
  ): { from?: string; copyMeds?: boolean; edit?: string } => {
    const search: { from?: string; copyMeds?: boolean; edit?: string } = {};
    if (typeof s.from === "string") search.from = s.from;
    if (s.copyMeds === "1" || s.copyMeds === 1 || s.copyMeds === true) search.copyMeds = true;
    if (typeof s.edit === "string") search.edit = s.edit;
    return search;
  },
  component: NewRx,
});

const localDate = () => format(new Date(), "yyyy-MM-dd");

type MedRow = Medicine & { _uid?: string };

const emptyMed = (): MedRow => ({
  _uid: uid(),
  name: "",
  generic_name: "",
  manufacturer: "",
  dosage_form: "",
  strength: "",
  dose: "",
  duration: "",
  instruction: "",
});

const stripMed = ({ _uid: _, ...med }: MedRow): Medicine => med;
const withMedKey = (med: Medicine): MedRow => ({ ...med, _uid: uid() });

const medicineKey = (medicine: Medicine) =>
  [
    medicine.name,
    medicine.generic_name,
    medicine.strength,
    medicine.dosage_form,
    medicine.manufacturer,
  ]
    .map((value) => (value ?? "").trim().toLocaleLowerCase())
    .join("|");

function buildRecentMedicines(rows: { medicines: unknown }[]) {
  const byMedicine = new Map<string, { medicine: Medicine; count: number; firstSeen: number }>();
  let position = 0;
  for (const row of rows) {
    if (!Array.isArray(row.medicines)) continue;
    for (const item of row.medicines) {
      position += 1;
      if (!item || typeof item !== "object") continue;
      const medicine = item as Medicine;
      if (!medicine.name?.trim()) continue;
      const key = medicineKey(medicine);
      const existing = byMedicine.get(key);
      if (existing) existing.count += 1;
      else byMedicine.set(key, { medicine, count: 1, firstSeen: position });
    }
  }
  return [...byMedicine.values()]
    .sort((a, b) => b.count - a.count || a.firstSeen - b.firstSeen)
    .map(({ medicine }) => medicine)
    .slice(0, 150);
}

function NewRx() {
  const navigate = useNavigate();
  const { from, copyMeds, edit } = useSearch({ from: "/_authenticated/new" });
  const isEdit = !!edit;
  const [doctor, setDoctor] = useState<DoctorProfile | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    patient_name: "",
    age: "",
    sex: "",
    mobile: "",
    weight: "",
    visit_date: localDate(),
    cc: "",
    oe_notes: "",
    bp: "",
    pulse: "",
    temp: "",
    inv: "",
    diagnosis: "",
    drug_history: "",
    advice: "",
    followup_days: "",
  });
  const [meds, setMeds] = useState<MedRow[]>([emptyMed()]);
  const [recentMedicines, setRecentMedicines] = useState<Medicine[]>([]);
  const [lastRxId, setLastRxId] = useState<string | null>(null);
  const [lastRxDate, setLastRxDate] = useState<string | null>(null);
  const [patientId, setPatientId] = useState<string | null>(null);
  const [showMetaOverride, setShowMetaOverride] = useState<boolean | null>(null);

  useEffect(() => {
    if (edit) return;
    (async () => {
      const { data } = await supabase.from("doctor_profiles").select("*").maybeSingle();
      if (data) {
        setDoctor(data as DoctorProfile);
        return;
      }
      const activeTpl = await loadActiveTemplate().catch(() => null);
      if (activeTpl) {
        setDoctor({ ...(activeTpl.data as DoctorProfile), user_id: activeTpl.user_id });
      }
    })();
  }, [edit]);

  // A doctor's own prescribing history is an immediate personal formulary.
  // It also keeps autocomplete useful while an optional licensed catalog is
  // being imported into the medicine_catalog table.
  useEffect(() => {
    (async () => {
      const { data, error } = await supabase
        .from("prescriptions")
        .select("medicines")
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(300);
      if (!error)
        setRecentMedicines(buildRecentMedicines((data ?? []) as { medicines: unknown }[]));
    })();
  }, []);

  // Generate a preview patient ID for brand-new prescriptions so the barcode shows in the live preview
  useEffect(() => {
    if (!edit && !from && !patientId) setPatientId(generatePatientId());
  }, [edit, from, patientId]);

  // Edit mode: load full prescription into the form
  useEffect(() => {
    if (!edit) return;
    (async () => {
      const { data } = await supabase
        .from("prescriptions")
        .select("*")
        .eq("id", edit)
        .maybeSingle();
      if (!data) {
        toast.error("Prescription not found");
        return;
      }
      const p = data as unknown as Prescription;
      setForm({
        patient_name: p.patient_name ?? "",
        age: p.age ?? "",
        sex: p.sex ?? "",
        mobile: p.mobile ?? "",
        weight: p.weight ?? "",
        visit_date: (p.visit_date ?? localDate()).slice(0, 10),
        cc: p.cc ?? "",
        oe_notes: p.oe_notes ?? "",
        bp: p.bp ?? "",
        pulse: p.pulse ?? "",
        temp: p.temp ?? "",
        inv: p.inv ?? "",
        diagnosis: p.diagnosis ?? "",
        drug_history: p.drug_history ?? "",
        advice: p.advice ?? "",
        followup_days: p.followup_days ?? "",
      });
      if (Array.isArray(p.medicines) && p.medicines.length) setMeds(p.medicines.map(withMedKey));
      setPatientId(p.patient_id ?? generatePatientId());
      if (p.branding_snapshot) {
        setDoctor(p.branding_snapshot as DoctorProfile);
      } else {
        const { data: currentDoctor } = await supabase
          .from("doctor_profiles")
          .select("*")
          .maybeSingle();
        if (currentDoctor) setDoctor(currentDoctor as DoctorProfile);
      }
    })();
  }, [edit]);

  useEffect(() => {
    if (!from) return;
    (async () => {
      const { data } = await supabase
        .from("prescriptions")
        .select("*")
        .eq("id", from)
        .maybeSingle();
      if (!data) return;
      const p = data as unknown as Prescription;
      setForm((f) => ({
        ...f,
        patient_name: p.patient_name ?? "",
        age: p.age ?? "",
        sex: p.sex ?? "",
        mobile: p.mobile ?? "",
        weight: p.weight ?? "",
      }));
      setLastRxId(p.id);
      setLastRxDate(p.visit_date ?? p.created_at ?? null);
      setPatientId(p.patient_id ?? generatePatientId());
      if (copyMeds && Array.isArray(p.medicines) && p.medicines.length) {
        setMeds(p.medicines.map(withMedKey));
      }
      toast.success(`Loaded ${p.patient_name}${copyMeds ? " with previous medicines" : ""}`);
    })();
  }, [from, copyMeds]);

  const pickPatient = (p: {
    patient_name: string;
    age: string | null;
    sex: string | null;
    mobile: string | null;
    weight: string | null;
    last_id?: string;
    last_visit?: string;
    patient_id?: string | null;
  }) => {
    setForm((f) => ({
      ...f,
      patient_name: p.patient_name,
      age: p.age ?? "",
      sex: p.sex ?? "",
      mobile: p.mobile ?? "",
      weight: p.weight ?? "",
    }));
    setLastRxId(p.last_id ?? null);
    setLastRxDate(p.last_visit ?? null);
    setPatientId(p.patient_id ?? generatePatientId());
    toast.success(`Loaded ${p.patient_name}`);
  };

  const clearPatient = () => {
    setForm((f) => ({ ...f, patient_name: "", age: "", sex: "", mobile: "", weight: "" }));
    setLastRxId(null);
    setLastRxDate(null);
    setPatientId(null);
  };

  const copyMedsFromLast = async () => {
    if (!lastRxId) return;
    const { data } = await supabase
      .from("prescriptions")
      .select("medicines")
      .eq("id", lastRxId)
      .maybeSingle();
    const prev = (data?.medicines ?? []) as Medicine[];
    if (!prev.length) {
      toast.error("No medicines on the previous prescription");
      return;
    }
    setMeds(prev.map(withMedKey));
    toast.success(
      `Loaded ${prev.length} medicine${prev.length > 1 ? "s" : ""} from previous visit`,
    );
  };

  const update = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const updateMed = (i: number, k: keyof Medicine, v: string) =>
    setMeds((m) => m.map((x, idx) => (idx === i ? { ...x, [k]: v } : x)));

  const save = async (thenPrint: boolean) => {
    if (!form.patient_name.trim()) {
      toast.error("Patient name is required");
      return;
    }
    if (!doctor) {
      toast.error("Complete the doctor profile before saving a prescription");
      return;
    }
    setSaving(true);
    const { data: userRes } = await supabase.auth.getUser();
    const user_id = userRes.user?.id;
    if (!user_id) {
      setSaving(false);
      toast.error("Not signed in");
      return;
    }
    const cleanMeds = meds.filter((m) => m.name.trim()).map(stripMed);

    const pid = patientId ?? generatePatientId();
    if (!patientId) setPatientId(pid);

    const snapshotDoctor: DoctorProfile =
      showMetaOverride === null
        ? doctor
        : { ...doctor, show_generic_manufacturer: showMetaOverride };

    let savedId: string | undefined;
    if (isEdit && edit) {
      const { data, error } = await supabase
        .from("prescriptions")
        .update({
          ...form,
          medicines: cleanMeds,
          patient_id: pid,
          ...(showMetaOverride === null
            ? {}
            : { branding_snapshot: snapshotDoctor as unknown as Json }),
        })
        .eq("id", edit)
        .select("id")
        .single();
      if (error) {
        setSaving(false);
        toast.error(error.message);
        return;
      }
      savedId = data.id;
    } else {
      const { data, error } = await supabase
        .from("prescriptions")
        .insert({
          ...form,
          user_id,
          medicines: cleanMeds,
          patient_id: pid,
          branding_snapshot: snapshotDoctor as unknown as Json,
        })
        .select("id")
        .single();
      if (error) {
        setSaving(false);
        toast.error(error.message);
        return;
      }
      savedId = data.id;
    }
    setSaving(false);
    toast.success(isEdit ? "Prescription updated" : "Prescription saved");
    navigate({
      to: "/p/$id",
      params: { id: savedId! },
      search: { autoPrint: thenPrint },
    });
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 no-print">
        <h1 className="text-2xl font-semibold">
          {isEdit ? "Edit prescription" : "New prescription"}
        </h1>
        <div className="flex gap-2">
          <button
            onClick={() => save(false)}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-md border bg-card px-4 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50"
          >
            <Save className="h-4 w-4" /> {isEdit ? "Update" : "Save"}
          </button>
          <button
            onClick={() => save(true)}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            <Printer className="h-4 w-4" /> {isEdit ? "Update & Print" : "Save & Print"}
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)]">
        {/* Form */}
        <div className="space-y-5 no-print">
          <Card title="Patient">
            <div className="mb-3">
              <PatientPicker
                onPick={pickPatient}
                onClear={clearPatient}
                hasPatient={!!form.patient_name.trim()}
              />
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                Pick a returning patient to auto-fill name, age, sex, mobile, weight.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Name" className="col-span-2">
                <input
                  value={form.patient_name}
                  onChange={(e) => update("patient_name", e.target.value)}
                  className={inputCls}
                />
              </Field>
              <Field label="Age">
                <input
                  value={form.age}
                  onChange={(e) => update("age", e.target.value)}
                  className={inputCls}
                />
              </Field>
              <Field label="Sex">
                <select
                  value={form.sex}
                  onChange={(e) => update("sex", e.target.value)}
                  className={inputCls}
                >
                  <option value="">—</option>
                  <option>M</option>
                  <option>F</option>
                  <option value="O">Other</option>
                </select>
              </Field>
              <Field label="Mobile">
                <input
                  value={form.mobile}
                  onChange={(e) => update("mobile", e.target.value)}
                  className={inputCls}
                />
              </Field>
              <Field label="Weight">
                <input
                  value={form.weight}
                  onChange={(e) => update("weight", e.target.value)}
                  className={inputCls}
                  placeholder="e.g. 65 kg"
                />
              </Field>
              <Field label="Date" className="col-span-2">
                <input
                  type="date"
                  value={form.visit_date}
                  onChange={(e) => update("visit_date", e.target.value)}
                  className={inputCls}
                />
              </Field>
            </div>
          </Card>

          <Card title="Complaint & Examination">
            <Field label="C/C (Chief complaint)">
              <textarea
                rows={3}
                value={form.cc}
                onChange={(e) => update("cc", e.target.value)}
                className={inputCls}
              />
            </Field>
            <div className="grid grid-cols-3 gap-2 mt-2">
              <Field label="BP">
                <input
                  value={form.bp}
                  onChange={(e) => update("bp", e.target.value)}
                  className={inputCls}
                  placeholder="120/80"
                />
              </Field>
              <Field label="Pulse">
                <input
                  value={form.pulse}
                  onChange={(e) => update("pulse", e.target.value)}
                  className={inputCls}
                  placeholder="78/min"
                />
              </Field>
              <Field label="Temp">
                <input
                  value={form.temp}
                  onChange={(e) => update("temp", e.target.value)}
                  className={inputCls}
                  placeholder="98.4°F"
                />
              </Field>
            </div>
            <Field label="O/E notes" className="mt-2">
              <textarea
                rows={2}
                value={form.oe_notes}
                onChange={(e) => update("oe_notes", e.target.value)}
                className={inputCls}
              />
            </Field>
            <Field label="Dx (Diagnosis)" className="mt-2">
              <textarea
                rows={2}
                value={form.diagnosis}
                onChange={(e) => update("diagnosis", e.target.value)}
                className={inputCls}
                placeholder="e.g. T2DM, HTN"
              />
            </Field>
            <Field label="D/H (Drug history)" className="mt-2">
              <textarea
                rows={2}
                value={form.drug_history}
                onChange={(e) => update("drug_history", e.target.value)}
                className={inputCls}
                placeholder="Current / past medications"
              />
            </Field>
            <Field label="Investigations (Inv)" className="mt-2">
              <textarea
                rows={2}
                value={form.inv}
                onChange={(e) => update("inv", e.target.value)}
                className={inputCls}
                placeholder="CBC, FBS, etc."
              />
            </Field>
          </Card>

          <Card title="Rx Medications">
            <div className="mb-3 flex items-center justify-between gap-2 rounded-md border bg-muted/30 px-3 py-2 text-xs">
              <span className="font-medium text-foreground">Generic &amp; company on pad</span>
              <button
                type="button"
                role="switch"
                aria-checked={
                  (showMetaOverride ?? doctor?.show_generic_manufacturer ?? true) !== false
                }
                onClick={() =>
                  setShowMetaOverride(
                    (prev) => !((prev ?? doctor?.show_generic_manufacturer ?? true) !== false),
                  )
                }
                className={`rounded-full px-3 py-1 font-semibold transition ${
                  (showMetaOverride ?? doctor?.show_generic_manufacturer ?? true) !== false
                    ? "bg-primary text-primary-foreground"
                    : "border bg-background text-muted-foreground"
                }`}
              >
                {(showMetaOverride ?? doctor?.show_generic_manufacturer ?? true) !== false
                  ? "ON"
                  : "OFF"}
              </button>
            </div>
            {lastRxId && (
              <div className="mb-3 flex items-center justify-between gap-2 rounded-md border border-dashed bg-muted/40 px-3 py-2">
                <span className="text-xs text-muted-foreground">
                  Previous visit
                  {lastRxDate ? ` · ${formatRxDate(lastRxDate)}` : ""}
                </span>
                <button
                  type="button"
                  onClick={copyMedsFromLast}
                  className="inline-flex items-center gap-1.5 rounded-md border bg-background px-2.5 py-1 text-xs font-medium hover:bg-accent"
                >
                  <Repeat className="h-3.5 w-3.5" /> Repeat previous medicines
                </button>
              </div>
            )}
            <div className="space-y-3">
              {meds.map((m, i) => (
                <div key={m._uid ?? `m-${i}`} className="rounded-md border p-3 bg-background">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      Medicine #{i + 1}
                    </span>
                    {meds.length > 1 && (
                      <button
                        onClick={() => setMeds((arr) => arr.filter((_, idx) => idx !== i))}
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Brand / generic search" className="col-span-2">
                      <MedicineSearch
                        value={m}
                        recentMedicines={recentMedicines}
                        onChange={(medicine) =>
                          setMeds((items) =>
                            items.map((item, index) =>
                              index === i ? { ...medicine, _uid: item._uid } : item,
                            ),
                          )
                        }
                      />
                    </Field>
                    <Field label="Generic name">
                      <input
                        value={m.generic_name ?? ""}
                        onChange={(e) => updateMed(i, "generic_name", e.target.value)}
                        className={inputCls}
                        placeholder="e.g. Paracetamol"
                      />
                    </Field>
                    <Field label="Manufacturer / company">
                      <input
                        value={m.manufacturer ?? ""}
                        onChange={(e) => updateMed(i, "manufacturer", e.target.value)}
                        className={inputCls}
                        placeholder="e.g. Beximco"
                      />
                    </Field>
                    <Field label="Dosage form">
                      <input
                        value={m.dosage_form ?? ""}
                        onChange={(e) => updateMed(i, "dosage_form", e.target.value)}
                        className={inputCls}
                        placeholder="Tablet, capsule, syrup…"
                      />
                    </Field>
                    <Field label="Strength">
                      <input
                        value={m.strength ?? ""}
                        onChange={(e) => updateMed(i, "strength", e.target.value)}
                        className={inputCls}
                        placeholder="500 mg"
                      />
                    </Field>
                    <Field label="Dose" className="col-span-2">
                      <input
                        value={m.dose ?? ""}
                        onChange={(e) => updateMed(i, "dose", e.target.value)}
                        className={inputCls}
                        placeholder="১+০+১ টি"
                      />
                    </Field>
                    <div className="col-span-2 flex flex-wrap gap-1 -mt-1">
                      {[
                        "১+০+১ টি",
                        "১+১+১ টি",
                        "০+০+১ টি",
                        "০+১+০ টি",
                        "১+০+০ টি",
                        "১/২+০+১/২ টি",
                      ].map((d) => (
                        <Chip key={d} onClick={() => updateMed(i, "dose", d)}>
                          {d}
                        </Chip>
                      ))}
                    </div>
                    <Field label="Instruction" className="col-span-2">
                      <input
                        value={m.instruction}
                        onChange={(e) => updateMed(i, "instruction", e.target.value)}
                        className={inputCls}
                        placeholder="খাওয়ার পরে"
                      />
                    </Field>
                    <div className="col-span-2 flex flex-wrap gap-1 -mt-1">
                      {[
                        "খাওয়ার পরে",
                        "খাওয়ার আগে",
                        "ঘুমানোর আগে",
                        "ঘুম না হলে খাবেন",
                        "সকালে খালি পেটে",
                        "প্রয়োজনে",
                      ].map((d) => (
                        <Chip key={d} onClick={() => updateMed(i, "instruction", d)}>
                          {d}
                        </Chip>
                      ))}
                    </div>
                    <Field label="Duration" className="col-span-2">
                      <input
                        value={m.duration}
                        onChange={(e) => updateMed(i, "duration", e.target.value)}
                        className={inputCls}
                        placeholder="১ মাস"
                      />
                    </Field>
                    <div className="col-span-2 flex flex-wrap gap-1 -mt-1">
                      {["চলবে", "৭ দিন", "১৪ দিন", "১ মাস", "২ মাস", "৩ মাস"].map((d) => (
                        <Chip key={d} onClick={() => updateMed(i, "duration", d)}>
                          {d}
                        </Chip>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
              <button
                onClick={() => setMeds((m) => [...m, emptyMed()])}
                className="inline-flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-sm hover:bg-accent"
              >
                <Plus className="h-4 w-4" /> Add medicine
              </button>
            </div>
          </Card>

          <Card title="Advice & Follow-up">
            <Field label="Advice">
              <textarea
                rows={2}
                value={form.advice}
                onChange={(e) => update("advice", e.target.value)}
                className={inputCls}
              />
            </Field>
            <AdvicePicker value={form.advice} onChange={(value) => update("advice", value)} />
            <Field label="Follow-up after (days)" className="mt-2">
              <input
                value={form.followup_days}
                onChange={(e) => update("followup_days", e.target.value)}
                className={inputCls}
                placeholder="15"
              />
            </Field>
          </Card>
        </div>

        {/* Preview */}
        <ScaledPadFrame maxScale={0.82} className="rounded-lg border bg-muted/40 p-2">
          {doctor ? (
            <PrescriptionPad
              doctor={doctor}
              showGenericManufacturer={showMetaOverride ?? undefined}
              rx={{
                ...form,
                patient_id: patientId,
                medicines: meds.filter((m) => m.name.trim()).map(stripMed),
              }}
            />
          ) : (
            <div className="rx-pad shadow-lg flex items-center justify-center text-muted-foreground">
              Loading header…
            </div>
          )}
        </ScaledPadFrame>
      </div>
    </div>
  );
}

const inputCls =
  "w-full rounded-md border bg-background px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring";

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <h3 className="mb-3 text-sm font-semibold text-foreground">{title}</h3>
      {children}
    </div>
  );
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
function Chip({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-full border bg-background px-2 py-0.5 text-[11px] font-bn hover:bg-accent"
    >
      {children}
    </button>
  );
}
