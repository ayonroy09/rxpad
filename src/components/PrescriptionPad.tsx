import type { DoctorProfile, Medicine, Prescription } from "@/lib/rx-types";
import { BrandImage } from "@/components/BrandImage";
import { DEFAULT_CLINIC_LOGO, clinicArtwork } from "@/lib/branding-assets";
import { RxWatermark, type WatermarkVariant } from "@/components/RxWatermark";
import { Barcode } from "@/components/Barcode";
import { buildBarcodePayload } from "@/lib/patient-id";

type Props = {
  doctor: DoctorProfile;
  rx: Partial<Prescription> & { medicines: Medicine[] };
  className?: string;
};

function formatDate(d?: string | null) {
  if (!d) return "";
  try {
    const date = new Date(d);
    return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  } catch {
    return d;
  }
}

function formatDosageForm(form?: string) {
  const value = form?.trim();
  if (!value) return "";
  const abbreviations: Record<string, string> = {
    tablet: "Tab.",
    capsule: "Cap.",
    syrup: "Syp.",
    suspension: "Susp.",
    injection: "Inj.",
    inhaler: "Inhaler",
    cream: "Cream",
    ointment: "Oint.",
    drops: "Drops",
    sachet: "Sachet",
  };
  return abbreviations[value.toLocaleLowerCase()] ?? value;
}

export function PrescriptionPad({ doctor, rx, className }: Props) {
  const meds = rx.medicines ?? [];
  const brandColor = /^#[0-9a-f]{6}$/i.test(doctor.brand_color ?? "")
    ? doctor.brand_color!
    : "#315E7A";
  const bandColor = `${brandColor}18`;
  const appointmentPhone = doctor.appointment_phone || doctor.chamber_mobile;
  return (
    <div className={`rx-pad rx-print shadow-lg ${className ?? ""}`}>
      {/* Header band */}
      <div
        className="flex items-stretch border"
        style={{ backgroundColor: bandColor, borderColor: brandColor }}
      >
        <div className="flex-1 p-3 border-r border-black/40">
          <h1 className="font-bn-serif text-[22px] leading-tight font-bold">{doctor.name_bn}</h1>
          <div className="font-bn text-[11px] mt-1 whitespace-pre-line leading-snug">
            {doctor.degrees_bn}
          </div>
          <div className="font-bn text-[11px] leading-snug">{doctor.hospital_bn}</div>
          <div className="font-bn text-[11px] leading-snug">বিএমডিসি নং: {doctor.bmdc_no}</div>
          <div className="font-bn text-[11px] leading-snug font-semibold">
            {doctor.specialty_bn}
          </div>
        </div>
        {/* The clinic mark is always on the sheet: the server-hosted logo when it
            loads, the artwork bundled with the app when it does not. */}
        <div className="flex w-[29mm] shrink-0 flex-col items-center justify-center border-r border-black/25 px-2 py-2 text-center">
          <BrandImage
            src={clinicArtwork(doctor.logo_url, "logo")}
            fallback={DEFAULT_CLINIC_LOGO}
            alt="Clinic logo"
            className="max-h-[16mm] max-w-[23mm] object-contain"
          />
          {doctor.clinic_name_en ? (
            <div className="mt-1 text-[8.5px] font-semibold leading-tight">
              {doctor.clinic_name_en}
            </div>
          ) : null}
        </div>
        <div className="flex-1 p-3 text-right">
          <h1
            className="text-[22px] leading-tight font-bold"
            style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
          >
            {doctor.name_en}
          </h1>
          <div className="text-[11px] mt-1 whitespace-pre-line leading-snug">
            {doctor.degrees_en}
          </div>
          <div className="text-[11px] leading-snug">{doctor.hospital_en}</div>
          <div className="text-[11px] leading-snug">BMDC no: {doctor.bmdc_no}</div>
          <div className="text-[11px] leading-snug italic">{doctor.specialty_en}</div>
        </div>
      </div>

      {/* Patient strip: wide info block + narrow barcode block */}
      <div className="flex items-stretch border-x border-b border-black/80 text-[12px]">
        <div className="flex-1 px-3 py-2 grid grid-cols-2 gap-x-6 gap-y-1">
          <Row label="Name" value={rx.patient_name || ""} bold />
          <Row label="Age" value={`${rx.age || ""}${rx.sex ? ` / ${rx.sex}` : ""}`} />
          <Row label="Mobile" value={rx.mobile || ""} />
          <Row label="Weight" value={rx.weight || ""} />
          <Row label="Date" value={formatDate(rx.visit_date)} />
        </div>
        {rx.patient_id ? (
          <div
            className="border-l border-black/60 flex flex-col items-center justify-center px-2 py-1.5"
            style={{ width: "44mm" }}
          >
            <div className="text-[9px] font-semibold tracking-wide text-neutral-700 self-start mb-0.5">
              Patient ID:
            </div>
            <Barcode value={buildBarcodePayload(rx)} height={36} width={1.4} className="block" />
            <span className="text-[10px] font-mono tracking-[0.15em] mt-0.5">{rx.patient_id}</span>
          </div>
        ) : null}
      </div>

      {/* Body: sidebar + Rx */}
      <div className="relative flex flex-1 border-x border-b border-black/80">
        <RxWatermark
          variant={doctor.watermark as WatermarkVariant | undefined}
          customUrl={doctor.watermark_url}
        />
        {/* Sidebar */}
        <aside
          className="rx-sidebar relative z-10 w-[28%] border-r border-black/60 p-3 text-[12px]"
          style={{ backgroundColor: `${brandColor}0d` }}
        >
          <div className="mb-4">
            <div className="font-semibold">C/C</div>
            <div className="whitespace-pre-wrap min-h-[60px]">{rx.cc || ""}</div>
          </div>
          <div className="mb-4">
            <div className="font-semibold">O/E</div>
            <div>
              BP: <span>{rx.bp || ""}</span>
            </div>
            <div>
              Pulse: <span>{rx.pulse || ""}</span>
            </div>
            <div>
              Temp: <span>{rx.temp || ""}</span>
            </div>
            {rx.oe_notes ? <div className="whitespace-pre-wrap mt-1">{rx.oe_notes}</div> : null}
          </div>
          {rx.diagnosis ? (
            <div className="mb-4">
              <div className="font-semibold">Dx</div>
              <div className="whitespace-pre-wrap">{rx.diagnosis}</div>
            </div>
          ) : null}
          {rx.drug_history ? (
            <div className="mb-4">
              <div className="font-semibold">D/H</div>
              <div className="whitespace-pre-wrap">{rx.drug_history}</div>
            </div>
          ) : null}
          <div>
            <div className="font-semibold">Inv:</div>
            <div className="whitespace-pre-wrap">{rx.inv || ""}</div>
          </div>
        </aside>

        {/* Rx main */}
        <section className="relative z-10 flex-1 p-4 flex flex-col">
          <div className="mb-2" aria-hidden>
            <span className="text-4xl font-bold italic" style={{ fontFamily: "Georgia, serif" }}>
              ℞
            </span>
          </div>
          <ol className="flex-1 space-y-3 text-[13px] list-decimal pl-6 marker:font-semibold">
            {meds.map((m, i) => (
              <li key={i}>
                <div className="grid grid-cols-[1fr_auto_auto] gap-x-4 items-baseline">
                  <div>
                    <div className="font-semibold break-words">
                      {formatDosageForm(m.dosage_form) ? `${formatDosageForm(m.dosage_form)} ` : ""}
                      {m.name}
                      {m.strength ? <span className="font-normal"> {m.strength}</span> : null}
                    </div>
                    {m.generic_name || m.manufacturer ? (
                      <div className="text-[10.5px] leading-snug text-neutral-600 break-words">
                        {m.generic_name ? <span>Generic: {m.generic_name}</span> : null}
                        {m.generic_name && m.manufacturer ? <span> · </span> : null}
                        {m.manufacturer ? <span>{m.manufacturer}</span> : null}
                      </div>
                    ) : null}
                    {m.dose ? (
                      <div className="font-bn text-[13px] tracking-wide pl-1">{m.dose}</div>
                    ) : null}
                  </div>
                  <div className="font-bn text-[12.5px] text-neutral-700 whitespace-nowrap self-end pb-0.5">
                    {m.instruction || ""}
                  </div>
                  <div className="font-bn text-[12.5px] text-neutral-700 whitespace-nowrap self-end pb-0.5 min-w-[60px] text-right">
                    {m.duration || ""}
                  </div>
                </div>
              </li>
            ))}
          </ol>

          {rx.advice ? (
            <div className="mt-3 text-[12px]">
              <span className="font-semibold">Advice: </span>
              <span className="whitespace-pre-wrap">{rx.advice}</span>
            </div>
          ) : null}

          <div className="mt-auto pt-3 text-[12px] font-bn">
            পরবর্তী{" "}
            <span className="inline-block min-w-[40px] border-b border-dotted border-black/70 text-center px-1">
              {rx.followup_days || ""}
            </span>{" "}
            {doctor.followup_text_bn}।
          </div>
        </section>
      </div>

      {/* Dynamic clinic footer — letterhead style */}
      <div
        className="mt-2 overflow-hidden rounded-[4px] border text-[11px]"
        style={{ borderColor: brandColor }}
      >
        <div
          className="h-[3px] w-full"
          style={{
            background: `linear-gradient(90deg, ${brandColor} 0%, ${brandColor}88 55%, ${brandColor}22 100%)`,
          }}
        />
        <div className="grid grid-cols-[1fr_auto] items-stretch gap-4 px-3 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <BrandImage
                src={clinicArtwork(doctor.logo_url, "logo")}
                fallback={DEFAULT_CLINIC_LOGO}
                alt=""
                className="h-10 w-10 shrink-0 object-contain"
              />
              <div className="min-w-0">
                <div
                  className="font-bn text-[15.5px] font-bold leading-tight"
                  style={{ color: brandColor }}
                >
                  {doctor.chamber_name_bn}
                </div>
                {doctor.clinic_name_en ? (
                  <div className="text-[10.5px] font-semibold uppercase tracking-wide leading-tight text-neutral-700">
                    {doctor.clinic_name_en}
                  </div>
                ) : null}
                {doctor.clinic_tagline_bn || doctor.clinic_tagline_en ? (
                  <div className="font-bn text-[9.5px] italic leading-tight text-neutral-500">
                    {doctor.clinic_tagline_bn || doctor.clinic_tagline_en}
                  </div>
                ) : null}
              </div>
            </div>

            <div className="mt-1 font-bn leading-snug">{doctor.chamber_address_bn}</div>
            {doctor.clinic_address_en ? (
              <div className="leading-snug text-neutral-600">{doctor.clinic_address_en}</div>
            ) : null}

            {doctor.chamber2_name_bn ? (
              <div className="mt-1 font-bn text-[10px] leading-snug text-neutral-700">
                <strong>২য় চেম্বার:</strong> {doctor.chamber2_name_bn}
                {doctor.chamber2_address_bn ? `, ${doctor.chamber2_address_bn}` : ""}
                {doctor.chamber2_visit_time_bn ? ` · ${doctor.chamber2_visit_time_bn}` : ""}
                {doctor.chamber2_mobile ? ` · ${doctor.chamber2_mobile}` : ""}
              </div>
            ) : null}

            {doctor.clinic_email || doctor.clinic_website ? (
              <div className="mt-0.5 flex flex-wrap gap-x-3 text-[9.5px] text-neutral-600">
                {doctor.clinic_email ? <span>{doctor.clinic_email}</span> : null}
                {doctor.clinic_website ? (
                  <span>{doctor.clinic_website.replace(/^https?:\/\//i, "")}</span>
                ) : null}
              </div>
            ) : null}
          </div>

          <div
            className="flex min-w-[42mm] flex-col justify-center border-l pl-4 text-right"
            style={{ borderColor: `${brandColor}55` }}
          >
            {appointmentPhone ? (
              <>
                <div className="font-bn text-[10px] font-semibold text-neutral-600">
                  সিরিয়াল ও অ্যাপয়েন্টমেন্ট
                </div>
                <div
                  className="mt-0.5 text-[17px] font-bold tracking-wide"
                  style={{ color: brandColor }}
                >
                  {appointmentPhone}
                </div>
              </>
            ) : null}
            {doctor.chamber_mobile && doctor.chamber_mobile !== appointmentPhone ? (
              <div className="font-bn text-[10px] text-neutral-600">
                চেম্বার: {doctor.chamber_mobile}
              </div>
            ) : null}
          </div>
        </div>

        {doctor.visit_time_bn || doctor.off_day_bn || doctor.footer_note_bn ? (
          <div
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-1.5 font-bn text-[10.5px] text-white"
            style={{ backgroundColor: brandColor }}
          >
            {doctor.visit_time_bn ? (
              <span>
                <strong>রোগী দেখার সময়:</strong> {doctor.visit_time_bn}
              </span>
            ) : null}
            {doctor.off_day_bn ? <span>{doctor.off_day_bn}</span> : null}
            {doctor.footer_note_bn ? (
              <span className="font-semibold">{doctor.footer_note_bn}</span>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className="flex items-baseline gap-1.5 min-w-0">
      <span className="text-neutral-600 font-semibold shrink-0">{label}</span>
      <span className="text-neutral-500">:</span>
      <span className={`truncate ${bold ? "font-semibold" : ""}`}>{value}</span>
    </div>
  );
}
