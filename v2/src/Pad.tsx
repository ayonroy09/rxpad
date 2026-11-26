import JsBarcode from "jsbarcode";
import { useEffect, useRef } from "react";
import { useI18n } from "./i18n";
import type { ClinicProfile, ClinicalInfo, DoctorProfile, PatientInfo, RxItem } from "./profile";

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

export function toBnDigits(n: number | string): string {
  return String(n).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
}

const TIMING_BN = { before: "খাওয়ার আগে", after: "খাওয়ার পরে", middle: "খাওয়ার মাঝে" } as const;

interface PadProps {
  clinic: ClinicProfile;
  doctor?: DoctorProfile;
  patient: PatientInfo;
  clinical: ClinicalInfo;
  rx: RxItem[];
}

/** Short stable patient code encoded in the barcode (Crockford-style, no I/L/O/U). */
export function patientCode(patient: PatientInfo): string {
  const digits = patient.mobile.replace(/\D/g, "");
  const seed = (digits || patient.name || "RX").split("").reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  let out = "";
  let n = seed;
  for (let i = 0; i < 7; i++) {
    out += alphabet[n % alphabet.length];
    n = Math.floor(n / alphabet.length) + 17 * (i + 1);
  }
  return out;
}

function Barcode({ value }: { value: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!ref.current || !value) return;
    try {
      JsBarcode(ref.current, value, {
        format: "CODE128",
        displayValue: true,
        height: 30,
        width: 1.3,
        fontSize: 11,
        margin: 0,
        background: "#ffffff",
        lineColor: "#000000",
      });
      const svg = ref.current;
      svg.setAttribute("fill", "#000000");
      svg.querySelectorAll("rect, path").forEach((el) => {
        const node = el as SVGElement;
        if (node.tagName.toLowerCase() === "rect" && node.getAttribute("fill") === "#ffffff") return;
        node.setAttribute("fill", "#000000");
      });
    } catch {
      // ignore invalid payloads
    }
  }, [value]);
  return (
    <svg
      ref={ref}
      style={{ printColorAdjust: "exact", WebkitPrintColorAdjust: "exact", display: "block" }}
    />
  );
}

export function PrescriptionPad({ clinic, doctor, patient, clinical, rx }: PadProps) {
  const { lang } = useI18n();
  const bn = lang === "bn";
  const brand = clinic.brandColor || "#1d4ed8";
  const code = patientCode(patient);

  return (
    <article className="pad" aria-label={bn ? "প্রেসক্রিপশন" : "Prescription"}>
      <header className="pad-head">
        <div className="pad-head-cell pad-head-bn" lang="bn">
          {doctor ? (
            <>
              <h2 className="pad-doc-name-bn">{doctor.nameBn || doctor.name}</h2>
              {doctor.degreesBn && <p className="pad-doc-line">{doctor.degreesBn}</p>}
              {doctor.designationBn && <p className="pad-doc-line">{doctor.designationBn}</p>}
              {doctor.hospitalBn && <p className="pad-doc-line">{doctor.hospitalBn}</p>}
              {doctor.specialtyBn && <p className="pad-doc-line pad-specialty">{doctor.specialtyBn}</p>}
            </>
          ) : (
            <p className="pad-muted">{bn ? "ডাক্তার নির্বাচন করুন" : "Select a doctor"}</p>
          )}
        </div>
        <div className="pad-head-cell pad-head-logo">
          {clinic.logoProcessed ? (
            <img src={clinic.logoProcessed} alt={clinic.name} className="pad-logo" />
          ) : (
            <span className="pad-logo pad-logo-empty" aria-hidden="true" />
          )}
        </div>
        <div className="pad-head-cell pad-head-en">
          {doctor ? (
            <>
              <h2 className="pad-doc-name-en">{doctor.name}</h2>
              {doctor.degrees && <p className="pad-doc-line">{doctor.degrees}</p>}
              {doctor.designation && <p className="pad-doc-line">{doctor.designation}</p>}
              {doctor.hospitalEn && <p className="pad-doc-line">{doctor.hospitalEn}</p>}
              {doctor.specialty && <p className="pad-doc-line pad-specialty">{doctor.specialty}</p>}
              {doctor.bmdc && <p className="pad-doc-line">BMDC Reg: {doctor.bmdc}</p>}
            </>
          ) : null}
        </div>
      </header>
      <div className="pad-brand-band" style={{ background: brand }} aria-hidden="true" />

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
            {bn ? "তারিখ" : "Date"} : <strong>{patient.date || "—"}</strong>
          </span>
        </div>
        <div className="pad-patient-id" aria-hidden="true">
          <Barcode value={code} />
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
                <div className="pad-drug-main">
                  <p className="pad-drug-name">
                    {item.form}. {item.brand} {item.strength}
                  </p>
                  <p className="pad-drug-generic">{item.generic}</p>
                  <p className="pad-drug-dose">
                    {item.dose} · {TIMING_BN[item.timing]} · {toBnDigits(item.dose)}
                  </p>
                </div>
                <span className="pad-drug-duration" lang="bn">
                  {toBnDigits(`${item.durationDays} দিন`)}
                </span>
              </li>
            ))}
          </ol>

          {clinical.adviceBn.trim() && (
            <div className="pad-advice">
              <strong lang="bn">পরামর্শ:</strong> <span lang="bn">{clinical.adviceBn}</span>
            </div>
          )}
          {clinical.followUp.trim() && (
            <p className="pad-followup" lang="bn">
              {bn ? "পরবর্তী সাক্ষাৎ" : "Follow-up"}: {clinical.followUp}
            </p>
          )}
        </div>
      </div>

      <footer className="pad-foot">
        <div className="pad-foot-rule" style={{ background: `linear-gradient(90deg, transparent, ${brand}, transparent)` }} aria-hidden="true" />
        <div className="pad-foot-inner">
          {clinic.logoProcessed && <img src={clinic.logoProcessed} alt="" className="pad-foot-logo" />}
          <div className="pad-foot-contact">
            <p className="pad-foot-name" lang="bn">
              {clinic.nameBn || clinic.name}
            </p>
            {clinic.addressBn && (
              <p className="pad-foot-line" lang="bn">
                {clinic.addressBn}
              </p>
            )}
            {(clinic.appointmentPhone || clinic.phone) && (
              <p className="pad-foot-line">
                {bn ? "অ্যাপয়েন্টমেন্ট" : "Appointment"}: {clinic.appointmentPhone || clinic.phone}
              </p>
            )}
            {(clinic.email || clinic.website) && (
              <p className="pad-foot-line">
                {[clinic.website, clinic.email].filter(Boolean).join(" · ")}
              </p>
            )}
            {clinic.footerNoteBn && (
              <p className="pad-foot-line" lang="bn">
                {clinic.footerNoteBn}
              </p>
            )}
          </div>
        </div>
        {(clinic.visitTimeBn || clinic.offDayBn) && (
          <div className="pad-visit-band" style={{ background: brand }} lang="bn">
            {clinic.visitTimeBn && <span>রোগী দেখা: {clinic.visitTimeBn}</span>}
            {clinic.offDayBn && <span>বন্ধ: {clinic.offDayBn}</span>}
          </div>
        )}
      </footer>

      {clinic.logoProcessed && <img src={clinic.logoProcessed} alt="" className="pad-watermark" aria-hidden="true" />}
    </article>
  );
}
