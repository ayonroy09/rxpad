import { useI18n } from "./i18n";
import type { ClinicProfile, ClinicalInfo, DoctorProfile, PatientInfo, RxItem } from "./profile";

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

export function toBnDigits(n: number | string): string {
  return String(n).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
}

const TIMING_BN = { before: "খাওয়ার আগে", after: "খাওয়ার পরে", middle: "খাওয়ার মাঝে" } as const;
const TIMING_EN = { before: "before meal", after: "after meal", middle: "mid-meal" } as const;

interface PadProps {
  clinic: ClinicProfile;
  doctor?: DoctorProfile;
  patient: PatientInfo;
  clinical: ClinicalInfo;
  rx: RxItem[];
}

export function PrescriptionPad({ clinic, doctor, patient, clinical, rx }: PadProps) {
  const { lang } = useI18n();
  const bn = lang === "bn";

  return (
    <article className="pad" aria-label={bn ? "প্রেসক্রিপশন" : "Prescription"}>
      <header className="pad-head">
        <div className="pad-head-cell pad-head-clinic">
          {clinic.nameBn && <h2 className="pad-clinic-bn">{clinic.nameBn}</h2>}
          <p className="pad-clinic-name">{clinic.name}</p>
          {clinic.taglineBn && <p className="pad-muted">{clinic.taglineBn}</p>}
          {clinic.address && <p className="pad-muted">{clinic.address}</p>}
        </div>
        <div className="pad-head-cell pad-head-logo">
          {clinic.logoProcessed ? (
            <img src={clinic.logoProcessed} alt={clinic.name} className="pad-logo" />
          ) : (
            <span className="pad-logo pad-logo-empty" aria-hidden="true" />
          )}
        </div>
        <div className="pad-head-cell pad-head-doctor">
          {doctor ? (
            <>
              <h2 className="pad-doctor-name">
                {doctor.nameBn ? `${doctor.nameBn}` : doctor.name}
              </h2>
              {doctor.nameBn && doctor.name && <p className="pad-doctor-latin">{doctor.name}</p>}
              {doctor.degrees && <p className="pad-doctor-line">{doctor.degrees}</p>}
              {doctor.degreesBn && <p className="pad-doctor-line">{doctor.degreesBn}</p>}
              {doctor.designation && <p className="pad-doctor-line pad-muted">{doctor.designation}</p>}
              {doctor.designationBn && <p className="pad-doctor-line pad-muted">{doctor.designationBn}</p>}
              {doctor.bmdc && (
                <p className="pad-doctor-line">
                  {bn ? "বিএমডিসি নিবন্ধন" : "BMDC Reg"}: {doctor.bmdc}
                </p>
              )}
            </>
          ) : (
            <p className="pad-muted">{bn ? "ডাক্তার নির্বাচন করুন" : "Select a doctor"}</p>
          )}
        </div>
      </header>

      <div className="pad-patient">
        <div className="pad-patient-grid">
          <span>
            {bn ? "নাম" : "Name"} : <strong>{patient.name || "—"}</strong>
          </span>
          <span>
            {bn ? "বয়স" : "Age"} : <strong>{patient.age || "—"}</strong>
          </span>
          <span>
            {bn ? "ওজন" : "Weight"} : <strong>{patient.weight || "—"}</strong>
          </span>
          <span>
            {bn ? "মোবাইল" : "Mobile"} : <strong>{patient.mobile || "—"}</strong>
          </span>
          <span>
            {bn ? "তারিখ" : "Date"} : <strong>{patient.date || "—"}</strong>
          </span>
        </div>
        <div className="pad-patient-id" aria-hidden="true">
          <span className="pad-barcode" />
          <span className="pad-patient-code">RX{patient.mobile.replace(/\D/g, "").slice(-8) || "00000000"}</span>
        </div>
      </div>

      <div className="pad-body">
        <aside className="pad-left">
          {(
            [
              ["C/C", clinical.cc],
              ["O/E", clinical.oe],
              ["Dx", clinical.dx],
              ["D/H", clinical.dh],
              ["Inv", clinical.inv],
            ] as const
          )
            .filter(([, text]) => text.trim())
            .map(([label, text]) => (
              <section key={label} className="pad-left-block">
                <h3>{label}</h3>
                <p>{text}</p>
              </section>
            ))}
        </aside>

        <div className="pad-rx">
          <span className="pad-rx-symbol" aria-hidden="true">
            ℞
          </span>
          {rx.length === 0 && <p className="pad-muted">{bn ? "ঔষধ যোগ করুন" : "Add medicines"}</p>}
          <ol className="pad-drug-list">
            {rx.map((item, i) => (
              <li key={`${item.brand}-${i}`} className="pad-drug">
                <span className="pad-drug-index">{i + 1}.</span>
                <div>
                  <p className="pad-drug-name">
                    {item.form}. {item.brand} {item.strength}
                  </p>
                  <p className="pad-drug-generic">
                    Generic: {item.generic} · {item.maker}
                  </p>
                  <p className="pad-drug-dose">
                    {toBnDigits(item.dose)} · {TIMING_BN[item.timing]} ·{" "}
                    {toBnDigits(`${item.durationDays} দিন`)}{" "}
                    <span className="pad-drug-dose-en">
                      ({item.dose} · {TIMING_EN[item.timing]} · {item.durationDays}d)
                    </span>
                  </p>
                </div>
              </li>
            ))}
          </ol>

          {clinical.adviceBn.trim() && (
            <div className="pad-advice">
              <strong>{bn ? "পরামর্শ" : "Advice"}:</strong> <span lang="bn">{clinical.adviceBn}</span>
            </div>
          )}
          {clinical.followUp.trim() && (
            <p className="pad-followup">
              {bn ? "পরবর্তী সাক্ষাৎ" : "Follow-up"}: {clinical.followUp}
            </p>
          )}
        </div>
      </div>

      <footer className="pad-foot">
        <div className="pad-foot-inner">
          {clinic.logoProcessed && <img src={clinic.logoProcessed} alt="" className="pad-foot-logo" />}
          <div>
            <p className="pad-foot-name">
              {clinic.name}
              {clinic.taglineBn ? ` — ${clinic.taglineBn}` : ""}
            </p>
            <p className="pad-muted">
              {clinic.address}
              {clinic.phone ? ` · ${clinic.phone}` : ""}
              {clinic.email ? ` · ${clinic.email}` : ""}
            </p>
          </div>
          {clinic.nameBn && <p className="pad-foot-bn">{clinic.nameBn}</p>}
        </div>
      </footer>

      {clinic.logoProcessed && <img src={clinic.logoProcessed} alt="" className="pad-watermark" aria-hidden="true" />}
    </article>
  );
}
