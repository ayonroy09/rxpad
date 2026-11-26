import { useMemo, useState } from "react";
import { useI18n } from "./i18n";
import { PrescriptionPad } from "./Pad";
import {
  deletePrescription,
  loadPrescriptions,
  savePrescription,
  type SavedPrescription,
} from "./profile";
import { clearCustomFacilities, fetchSheetFacilities, loadCustomFacilities, saveCustomFacilities } from "./sheets";
import { downloadBackup, exportBackup, importBackup } from "./backup";
import { savePrescriptionPdf } from "./rx-pdf";
import {
  autofillBanglaName,
  loadActiveDoctorId,
  loadClinic,
  loadDoctors,
  lookupFacilityOnline,
  newDoctorId,
  removeLogoBackground,
  saveActiveDoctorId,
  saveClinic,
  saveDoctor,
  searchDoctors,
  type ClinicProfile,
  type ClinicalInfo,
  type DoctorDraft,
  type DoctorProfile,
  type PatientInfo,
  type RxItem,
} from "./profile";
import { getCatalog, searchDrugs, searchFacilities, type Drug, type Facility } from "./data";
import { SearchBox } from "./SearchBox";

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function Workspace() {
  const { t } = useI18n();

  const [clinic, setClinic] = useState<ClinicProfile | undefined>(() => loadClinic());
  const [doctors, setDoctors] = useState<DoctorProfile[]>(() => loadDoctors());
  const [doctorId, setDoctorId] = useState<string | undefined>(() => loadActiveDoctorId());
  const [newDoctor, setNewDoctor] = useState<DoctorDraft>({});
  const [showNewDoctor, setShowNewDoctor] = useState(false);

  const [onlineQuery, setOnlineQuery] = useState("");
  const [onlineResults, setOnlineResults] = useState<{ name: string; address?: string }[] | null>(null);
  const [onlineBusy, setOnlineBusy] = useState(false);
  const [logoNote, setLogoNote] = useState<string | null>(null);

  const [patient, setPatient] = useState<PatientInfo>({ name: "", age: "", weight: "", mobile: "", date: today() });
  const [clinical, setClinical] = useState<ClinicalInfo>({
    cc: "",
    oe: "",
    dx: "",
    dh: "",
    inv: "",
    adviceBn: "",
    followUp: "",
  });
  const [rx, setRx] = useState<RxItem[]>([]);

  const [history, setHistory] = useState<SavedPrescription[]>(() => loadPrescriptions());
  const [pdfNote, setPdfNote] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [sheetUrl, setSheetUrl] = useState("");
  const [sheetNote, setSheetNote] = useState<string | null>(null);
  const [sheetBusy, setSheetBusy] = useState(false);
  const [customCount, setCustomCount] = useState<number>(() => loadCustomFacilities().length);
  const [backupPass, setBackupPass] = useState("");
  const [backupNote, setBackupNote] = useState<string | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);

  const doctor = doctors.find((d) => d.id === doctorId);

  function pickClinic(name: string, address?: string) {
    const next: ClinicProfile = {
      name,
      address,
      nameBn: autofillBanglaName(name),
      taglineBn: "",
      phone: "",
      email: "",
    };
    setClinic(next);
    saveClinic(next);
  }

  async function searchOnline() {
    const q = onlineQuery.trim();
    if (!q) return;
    setOnlineBusy(true);
    setOnlineResults(null);
    try {
      setOnlineResults(await lookupFacilityOnline(q));
    } catch {
      setOnlineResults([]);
    } finally {
      setOnlineBusy(false);
    }
  }

  function onLogoChange(file?: File) {
    if (!file || !clinic) return;
    removeLogoBackground(file)
      .then((processed) => {
        const next = { ...clinic, logoDataUrl: processed, logoProcessed: processed };
        setClinic(next);
        saveClinic(next);
        setLogoNote(null);
      })
      .catch((err: Error) => {
        setLogoNote(err.message === "busy-background" || err.message === "no-flat-background" ? t.logoBusy : t.logoFailed);
      });
  }

  function updateClinic(patch: Partial<ClinicProfile>) {
    if (!clinic) return;
    const next = { ...clinic, ...patch };
    setClinic(next);
    saveClinic(next);
  }

  function saveNewDoctor() {
    const name = (newDoctor.name ?? "").trim();
    if (!name) return;
    const record: DoctorProfile = {
      id: newDoctor.id ?? newDoctorId(),
      name,
      nameBn: newDoctor.nameBn?.trim() || autofillBanglaName(name),
      degrees: newDoctor.degrees,
      degreesBn: newDoctor.degreesBn,
      designation: newDoctor.designation,
      designationBn: newDoctor.designationBn,
      bmdc: newDoctor.bmdc,
      specialty: newDoctor.specialty,
    };
    saveDoctor(record);
    setDoctors(loadDoctors());
    setDoctorId(record.id);
    saveActiveDoctorId(record.id);
    setNewDoctor({});
    setShowNewDoctor(false);
  }

  function addDrug(d: Drug) {
    setRx((items) => [
      ...items,
      { brand: d.brand, generic: d.generic, strength: d.strength, form: d.form, maker: d.maker, dose: "1+0+1", timing: "after", durationDays: 7 },
    ]);
  }

  function updateRx(i: number, patch: Partial<RxItem>) {
    setRx((items) => items.map((item, idx) => (idx === i ? { ...item, ...patch } : item)));
  }

  function onSaveRx() {
    if (!clinic || !doctor || !patient.name.trim()) return;
    savePrescription({ clinic, doctor, patient, clinical, rx });
    setHistory(loadPrescriptions());
  }

  async function onPdf(mode: "share" | "open") {
    if (!clinic || !doctor) return;
    setPdfBusy(true);
    setPdfNote(null);
    try {
      await savePrescriptionPdf(`Prescription ${patient.name || clinic.name}`, mode);
      setPdfNote(t.pdfDone);
    } catch (err) {
      setPdfNote(err instanceof Error && err.message === "no-pad" ? t.pdfNoPad : t.pdfFailed);
    } finally {
      setPdfBusy(false);
    }
  }

  async function onSheetImport() {
    const url = sheetUrl.trim();
    if (!url) return;
    setSheetBusy(true);
    setSheetNote(null);
    try {
      const rows = await fetchSheetFacilities(url);
      const merged = [...loadCustomFacilities(), ...rows];
      const seen = new Set<string>();
      const unique = merged.filter((f) => {
        const key = `${f.name}|${f.address ?? ""}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      saveCustomFacilities(unique);
      setCustomCount(unique.length);
      setSheetUrl("");
      setSheetNote(t.sheetImported(unique.length));
    } catch {
      setSheetNote(t.sheetFailed);
    } finally {
      setSheetBusy(false);
    }
  }

  function onSheetClear() {
    clearCustomFacilities();
    setCustomCount(0);
    setSheetNote(t.sheetCleared);
  }

  async function onBackupExport() {
    setBackupBusy(true);
    setBackupNote(null);
    try {
      const blob = await exportBackup(backupPass || undefined);
      downloadBackup(blob, `rxpad-backup-${new Date().toISOString().slice(0, 10)}${backupPass ? ".rxbak" : ".json"}`);
    } catch {
      setBackupNote(t.backupFailed);
    } finally {
      setBackupBusy(false);
    }
  }

  function onBackupImport(file?: File) {
    if (!file) return;
    setBackupBusy(true);
    setBackupNote(null);
    importBackup(file, backupPass || undefined)
      .then((backup) => {
        if (backup.clinic?.name) {
          saveClinic(backup.clinic);
          setClinic(loadClinic());
        }
        for (const doc of backup.doctors ?? []) saveDoctor(doc);
        if (backup.activeDoctorId) saveActiveDoctorId(backup.activeDoctorId);
        localStorage.setItem("rx2.prescriptions", JSON.stringify(backup.prescriptions ?? []));
        setDoctors(loadDoctors());
        setDoctorId(loadActiveDoctorId());
        setHistory(loadPrescriptions());
        setBackupNote(t.backupImported);
      })
      .catch((err: Error) => setBackupNote(err.message === "encrypted" ? t.backupNeedPass : t.backupFailed))
      .finally(() => setBackupBusy(false));
  }

  const onlineSection = useMemo(
    () => (
      <div className="online-search">
        <input
          type="search"
          value={onlineQuery}
          placeholder={t.onlinePlaceholder}
          onChange={(e) => setOnlineQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && searchOnline()}
          aria-label={t.onlineSearch}
        />
        <button type="button" className="btn-secondary" onClick={searchOnline} disabled={onlineBusy}>
          {onlineBusy ? "…" : t.onlineSearch}
        </button>
        {onlineResults && onlineResults.length === 0 && <p className="field-note">{t.onlineNone}</p>}
        {onlineResults && onlineResults.length > 0 && (
          <ul className="online-results">
            {onlineResults.map((r) => (
              <li key={`${r.name}-${r.address ?? ""}`}>
                <button
                  type="button"
                  onClick={() => {
                    pickClinic(r.name, r.address);
                    setOnlineResults(null);
                    setOnlineQuery("");
                  }}
                >
                  <strong>{r.name}</strong>
                  <span className="match-sub">{r.address ?? ""} · OpenStreetMap</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onlineQuery, onlineResults, onlineBusy, t],
  );

  if (!clinic) {
    return (
      <section className="panel" aria-labelledby="setup-title">
        <h2 id="setup-title" className="panel-title">
          {t.myClinic}
        </h2>
        <p className="panel-hint">{t.myClinicHint}</p>
        <SearchBox<Facility>
          items={getCatalog().facilities}
          search={searchFacilities}
          placeholder={t.myClinicPlaceholder}
          initialHint={t.initialHintClinics}
          emptyText={t.emptyClinics}
          detailLabel={t.selected}
          resultsLabel={t.resultsCount}
          renderMatch={(f) => (
            <>
              <strong>{f.name}</strong>
              <span className="match-sub">
                {t[f.kind]}
                {f.address ? ` · ${f.address}` : ""}
              </span>
            </>
          )}
          renderDetail={(f) => (
            <button type="button" className="btn-primary" onClick={() => pickClinic(f.name, f.address)}>
              {t.useThisClinic}
            </button>
          )}
        />
        <p className="field-note">{t.onlineNote}</p>
        {onlineSection}
      </section>
    );
  }

  return (
    <>
      <section className="panel" aria-labelledby="clinic-title">
        <h2 id="clinic-title" className="panel-title">
          {t.myClinic}: {clinic.name}
        </h2>
        <div className="clinic-setup">
          <label className="rx-field">
            <span>{t.clinicNameBn}</span>
            <input value={clinic.nameBn ?? ""} onChange={(e) => updateClinic({ nameBn: e.target.value })} />
          </label>
          <label className="rx-field">
            <span>{t.phone}</span>
            <input value={clinic.phone ?? ""} onChange={(e) => updateClinic({ phone: e.target.value })} />
          </label>
          <label className="rx-field">
            <span>{t.email}</span>
            <input value={clinic.email ?? ""} onChange={(e) => updateClinic({ email: e.target.value })} />
          </label>
          <label className="rx-field">
            <span>{t.taglineBn}</span>
            <input value={clinic.taglineBn ?? ""} onChange={(e) => updateClinic({ taglineBn: e.target.value })} />
          </label>
          <label className="rx-field">
            <span>{t.appointmentPhone}</span>
            <input
              value={clinic.appointmentPhone ?? ""}
              onChange={(e) => updateClinic({ appointmentPhone: e.target.value })}
            />
          </label>
          <label className="rx-field">
            <span>{t.visitTimeBn}</span>
            <input
              value={clinic.visitTimeBn ?? ""}
              onChange={(e) => updateClinic({ visitTimeBn: e.target.value })}
            />
          </label>
          <label className="rx-field">
            <span>{t.offDayBn}</span>
            <input value={clinic.offDayBn ?? ""} onChange={(e) => updateClinic({ offDayBn: e.target.value })} />
          </label>
          <label className="rx-field">
            <span>{t.footerNoteBn}</span>
            <input
              value={clinic.footerNoteBn ?? ""}
              onChange={(e) => updateClinic({ footerNoteBn: e.target.value })}
            />
          </label>
          <label className="rx-field">
            <span>{t.brandColor}</span>
            <input
              type="color"
              value={clinic.brandColor || "#1d4ed8"}
              onChange={(e) => updateClinic({ brandColor: e.target.value })}
            />
          </label>
        </div>
        <div className="logo-row">
          <label className="btn-secondary logo-upload">
            {t.logoUpload}
            <input type="file" accept="image/*" onChange={(e) => onLogoChange(e.target.files?.[0])} />
          </label>
          {clinic.logoProcessed && <img src={clinic.logoProcessed} alt="" className="logo-thumb" />}
          {logoNote && (
            <p className="field-note" role="alert">
              {logoNote}
            </p>
          )}
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              setClinic(undefined);
              saveClinic({ name: "", logoProcessed: undefined });
              localStorage.removeItem("rx2.profile.clinic");
            }}
          >
            {t.changeClinic}
          </button>
        </div>
      </section>

      <section className="panel" aria-labelledby="doctor-title">
        <h2 id="doctor-title" className="panel-title">
          {t.doctors}
        </h2>
        {doctor && (
          <p className="active-doctor">
            {t.activeDoctor}: <strong>{doctor.name}</strong>
            {doctor.bmdc ? ` · ${t.bmdcShort} ${doctor.bmdc}` : ""}
          </p>
        )}
        <SearchBox<DoctorProfile>
          items={doctors}
          search={searchDoctors}
          placeholder={t.doctorPlaceholder}
          initialHint={t.doctorHint}
          emptyText={t.doctorEmpty}
          detailLabel={t.selected}
          resultsLabel={t.resultsCount}
          renderMatch={(d) => (
            <>
              <strong>{d.name}</strong>
              <span className="match-sub">
                {d.degrees ?? ""}
                {d.bmdc ? ` · BMDC ${d.bmdc}` : ""}
              </span>
            </>
          )}
          renderDetail={(d) => (
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setDoctorId(d.id);
                saveActiveDoctorId(d.id);
              }}
            >
              {t.useThisDoctor}
            </button>
          )}
        />
        {!showNewDoctor ? (
          <button type="button" className="btn-secondary" onClick={() => setShowNewDoctor(true)}>
            {t.addDoctor}
          </button>
        ) : (
          <div className="doctor-form">
            <label className="rx-field">
              <span>{t.drName}</span>
              <input
                value={newDoctor.name ?? ""}
                onChange={(e) =>
                  setNewDoctor((d) => ({
                    ...d,
                    name: e.target.value,
                    nameBn: d.nameBnManuallySet ? d.nameBn : autofillBanglaName(e.target.value),
                  }))
                }
              />
            </label>
            <label className="rx-field">
              <span>
                {t.drNameBn} <small>({t.translitHint})</small>
              </span>
              <input
                value={newDoctor.nameBn ?? ""}
                onChange={(e) => setNewDoctor((d) => ({ ...d, nameBn: e.target.value, nameBnManuallySet: true }))}
              />
            </label>
            <label className="rx-field">
              <span>{t.drDegrees}</span>
              <input
                value={newDoctor.degrees ?? ""}
                onChange={(e) =>
                  setNewDoctor((d) => ({
                    ...d,
                    degrees: e.target.value,
                    degreesBn: d.degreesBnManuallySet ? d.degreesBn : e.target.value,
                  }))
                }
              />
            </label>
            <label className="rx-field">
              <span>{t.drDegreesBn}</span>
              <input
                value={newDoctor.degreesBn ?? ""}
                onChange={(e) => setNewDoctor((d) => ({ ...d, degreesBn: e.target.value, degreesBnManuallySet: true }))}
              />
            </label>
            <label className="rx-field">
              <span>{t.drDesignation}</span>
              <input value={newDoctor.designation ?? ""} onChange={(e) => setNewDoctor((d) => ({ ...d, designation: e.target.value }))} />
            </label>
            <label className="rx-field">
              <span>{t.drBmdc}</span>
              <input value={newDoctor.bmdc ?? ""} onChange={(e) => setNewDoctor((d) => ({ ...d, bmdc: e.target.value }))} />
            </label>
            <div className="form-actions">
              <button type="button" className="btn-primary" onClick={saveNewDoctor}>
                {t.save}
              </button>
              <button type="button" className="btn-secondary" onClick={() => setShowNewDoctor(false)}>
                {t.cancel}
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="panel" aria-labelledby="write-title">
        <h2 id="write-title" className="panel-title">
          {t.writeRx}
        </h2>
        <div className="write-grid">
          <label className="rx-field">
            <span>{t.pName}</span>
            <input value={patient.name} onChange={(e) => setPatient({ ...patient, name: e.target.value })} />
          </label>
          <label className="rx-field">
            <span>{t.pAge}</span>
            <input value={patient.age} onChange={(e) => setPatient({ ...patient, age: e.target.value })} />
          </label>
          <label className="rx-field">
            <span>{t.pWeight}</span>
            <input value={patient.weight} onChange={(e) => setPatient({ ...patient, weight: e.target.value })} />
          </label>
          <label className="rx-field">
            <span>{t.pMobile}</span>
            <input value={patient.mobile} onChange={(e) => setPatient({ ...patient, mobile: e.target.value })} />
          </label>
        </div>
        <div className="write-grid clinical">
          <label className="rx-field">
            <span>C/C</span>
            <textarea rows={2} value={clinical.cc} onChange={(e) => setClinical({ ...clinical, cc: e.target.value })} />
          </label>
          <label className="rx-field">
            <span>O/E</span>
            <textarea rows={2} value={clinical.oe} onChange={(e) => setClinical({ ...clinical, oe: e.target.value })} />
          </label>
          <label className="rx-field">
            <span>Dx</span>
            <textarea rows={2} value={clinical.dx} onChange={(e) => setClinical({ ...clinical, dx: e.target.value })} />
          </label>
          <label className="rx-field">
            <span>D/H</span>
            <textarea rows={2} value={clinical.dh} onChange={(e) => setClinical({ ...clinical, dh: e.target.value })} />
          </label>
          <label className="rx-field">
            <span>Inv</span>
            <textarea rows={2} value={clinical.inv} onChange={(e) => setClinical({ ...clinical, inv: e.target.value })} />
          </label>
          <label className="rx-field">
            <span>{t.adviceLabel}</span>
            <textarea rows={2} value={clinical.adviceBn} onChange={(e) => setClinical({ ...clinical, adviceBn: e.target.value })} />
          </label>
        </div>

        <p className="panel-hint">{t.addDrugsHint}</p>
        <SearchBox<Drug>
          items={getCatalog().drugs}
          search={searchDrugs}
          placeholder={t.searchPlaceholderDrugs}
          initialHint={t.initialHintDrugs}
          emptyText={t.emptyDrugs}
          detailLabel={t.selected}
          resultsLabel={t.resultsCount}
          renderMatch={(d) => (
            <>
              <strong>{d.brand}</strong>
              <span className="match-sub">
                {d.generic} · {d.strength} · {d.form}
              </span>
            </>
          )}
          renderDetail={(d) => (
            <button type="button" className="btn-primary" onClick={() => addDrug(d)}>
              {t.addRx}
            </button>
          )}
        />

        <ul className="rx-rows">
          {rx.map((item, i) => (
            <li key={i} className="rx-row">
              <span className="rx-row-name">
                {item.form}. {item.brand} {item.strength}
              </span>
              <label>
                <span>{t.doseLabel}</span>
                <input value={item.dose} onChange={(e) => updateRx(i, { dose: e.target.value })} />
              </label>
              <label>
                <span>{t.timingLabel}</span>
                <select value={item.timing} onChange={(e) => updateRx(i, { timing: e.target.value as RxItem["timing"] })}>
                  <option value="before">{t.timingBefore}</option>
                  <option value="after">{t.timingAfter}</option>
                  <option value="middle">{t.timingMiddle}</option>
                </select>
              </label>
              <label>
                <span>{t.durationLabel}</span>
                <input
                  type="number"
                  min={1}
                  value={item.durationDays}
                  onChange={(e) => updateRx(i, { durationDays: Math.max(1, Number(e.target.value) || 1) })}
                />
              </label>
              <button type="button" className="btn-secondary" onClick={() => setRx(rx.filter((_, idx) => idx !== i))}>
                {t.remove}
              </button>
            </li>
          ))}
        </ul>

        <div className="form-actions">
          <button
            type="button"
            className="btn-primary"
            disabled={!clinic || !doctor || !patient.name.trim() || rx.length === 0}
            onClick={onSaveRx}
          >
            {t.saveRx}
          </button>
          <button type="button" className="btn-secondary" disabled={pdfBusy || !clinic || !doctor} onClick={() => onPdf("share")}>
            {pdfBusy ? "…" : t.pdf}
          </button>
        </div>
        {pdfNote && (
          <p className="field-note" role="status">
            {pdfNote}
          </p>
        )}
      </section>

      <section className="panel" aria-labelledby="history-title">
        <h2 id="history-title" className="panel-title">
          {t.history}
        </h2>
        {history.length === 0 ? (
          <p className="panel-hint">{t.historyEmpty}</p>
        ) : (
          <ul className="history-list">
            {history.map((h) => (
              <li key={h.id} className="history-row">
                <span>
                  <strong>{h.patient.name}</strong> · {h.savedAt.slice(0, 10)} · {h.rx.length} ℞
                </span>
                <span className="history-actions">
                  <button type="button" className="btn-secondary" onClick={() => setHistory(loadPrescriptions())}>
                    {t.restore}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      deletePrescription(h.id);
                      setHistory(loadPrescriptions());
                    }}
                  >
                    {t.deleteRx}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel" aria-labelledby="data-title">
        <h2 id="data-title" className="panel-title">
          {t.dataUpdates}
        </h2>
        <p className="panel-hint">{t.dataUpdatesHint}</p>
        <div className="form-actions">
          <input
            type="url"
            className="sheet-input"
            value={sheetUrl}
            placeholder={t.sheetPlaceholder}
            onChange={(e) => setSheetUrl(e.target.value)}
          />
          <button type="button" className="btn-primary" disabled={sheetBusy || !sheetUrl.trim()} onClick={onSheetImport}>
            {sheetBusy ? "…" : t.sheetImport}
          </button>
        </div>
        <p className="field-note" role="status">
          {sheetNote ?? (customCount > 0 ? t.sheetCount(customCount) : null)}
        </p>
        {customCount > 0 && (
          <button type="button" className="btn-secondary" onClick={onSheetClear}>
            {t.clearSheet}
          </button>
        )}
      </section>

      <section className="panel" aria-labelledby="backup-title">
        <h2 id="backup-title" className="panel-title">
          {t.backup}
        </h2>
        <p className="panel-hint">{t.backupHint}</p>
        <label className="rx-field">
          <span>{t.backupPassphrase}</span>
          <input type="password" value={backupPass} onChange={(e) => setBackupPass(e.target.value)} />
        </label>
        <div className="form-actions">
          <button type="button" className="btn-primary" disabled={backupBusy} onClick={onBackupExport}>
            {backupBusy ? "…" : t.backupExport}
          </button>
          <label className="btn-secondary backup-import">
            {t.backupImport}
            <input type="file" accept=".json,.rxbak,application/json" onChange={(e) => onBackupImport(e.target.files?.[0])} />
          </label>
        </div>
        {backupNote && (
          <p className="field-note" role="status">
            {backupNote}
          </p>
        )}
      </section>

      <PrescriptionPad clinic={clinic} doctor={doctor} patient={patient} clinical={clinical} rx={rx} />
    </>
  );
}
