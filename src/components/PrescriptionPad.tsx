import type { CSSProperties } from "react";
import type { DoctorProfile, Medicine, PadDesign, Prescription } from "@/lib/rx-types";
import { BrandImage } from "@/components/BrandImage";
import { DEFAULT_CLINIC_LOGO, clinicArtwork } from "@/lib/branding-assets";
import { RxWatermark, type WatermarkVariant } from "@/components/RxWatermark";
import { RxSymbol } from "@/components/RxSymbol";
import { Barcode } from "@/components/Barcode";
import { buildBarcodePayload } from "@/lib/patient-id";
import { resolveBnFontStack, resolveEnFontStack } from "@/lib/rx-fonts";
import {
  formatContactLine,
  formatDosageForm,
  formatOffDay,
  formatRxDate,
  hasCustomLogo,
  parseDoseTriplet,
} from "@/lib/rx-format";

export { formatRxDate };

type Props = {
  doctor: DoctorProfile;
  rx: Partial<Prescription> & { medicines: Medicine[] };
  /** Explicit view override for generic & manufacturer lines (falls back to doctor setting). */
  showGenericManufacturer?: boolean;
  className?: string;
};

function doctorHeadingSize(name: string): string {
  const len = name.trim().length;
  if (len > 36) return "text-[16px]";
  if (len > 26) return "text-[17.5px]";
  return "text-[19px]";
}

/** Renders the doctor's bilingual A4 prescription sheet in the selected design and practice mode. */
export function PrescriptionPad({ doctor, rx, showGenericManufacturer, className }: Props) {
  const meds = rx.medicines ?? [];
  const design: PadDesign = doctor.pad_design ?? "classic";
  const isPersonal = doctor.practice_mode === "personal";
  const showMeta = (showGenericManufacturer ?? doctor.show_generic_manufacturer ?? true) !== false;
  const brandColor = /^#[0-9a-f]{6}$/i.test(doctor.brand_color ?? "")
    ? doctor.brand_color!
    : "#315E7A";
  const bnStack = resolveBnFontStack(doctor.bn_font);
  const enStack = resolveEnFontStack(doctor.en_font);
  const appointmentPhone = doctor.appointment_phone || doctor.chamber_mobile;
  const customLogo = hasCustomLogo(doctor);
  const offDay = formatOffDay(doctor.visit_time_bn, doctor.off_day_bn);
  const contactLine = !isPersonal
    ? formatContactLine(doctor.clinic_email, doctor.clinic_website)
    : "";

  const isClassic = design === "classic";
  const renderBnDoctorBlock = (alignRight = false, hideSpecialty = false) => (
    <div
      className={`min-w-0 flex-1 ${isClassic ? "px-3 py-2.5" : "py-3 pl-5 pr-3"} ${alignRight ? "text-right" : ""}`}
    >
      <h1
        className={`font-bn-serif ${doctorHeadingSize(doctor.name_bn)} leading-snug font-bold text-neutral-950 [text-wrap:balance]`}
      >
        {doctor.name_bn}
      </h1>
      {doctor.degrees_bn ? (
        <div className="font-bn mt-1 whitespace-pre-line text-[10.5px] leading-snug text-neutral-800">
          {doctor.degrees_bn}
        </div>
      ) : null}
      {design !== "classic" && !hideSpecialty && doctor.specialty_bn ? (
        <div
          className="font-bn mt-0.5 text-[11px] leading-snug font-bold"
          style={{ color: brandColor }}
        >
          {doctor.specialty_bn}
        </div>
      ) : null}
      {doctor.hospital_bn ? (
        <div className="font-bn text-[10.5px] leading-snug text-neutral-800">
          {doctor.hospital_bn}
        </div>
      ) : null}
      {doctor.doctor_description_bn ? (
        <div className="font-bn mt-1 whitespace-pre-line text-[10px] leading-snug text-neutral-600">
          {doctor.doctor_description_bn}
        </div>
      ) : null}
      {doctor.bmdc_no ? (
        <div className="font-bn mt-0.5 text-[10px] font-medium leading-snug text-neutral-700">
          বিএমডিসি নং: {doctor.bmdc_no}
        </div>
      ) : null}
      {design === "classic" && !hideSpecialty && doctor.specialty_bn ? (
        <div className="font-bn mt-0.5 text-[11px] leading-snug font-bold text-neutral-900">
          {doctor.specialty_bn}
        </div>
      ) : null}
    </div>
  );

  const renderEnDoctorBlock = (alignRight = true, hideSpecialty = false) => (
    <div
      className={`min-w-0 flex-1 ${isClassic ? "px-3 py-2.5" : alignRight ? "py-3 pl-3 pr-5" : "py-3 pl-5 pr-3"} ${alignRight ? "text-right" : ""}`}
    >
      <h1
        className={`${doctorHeadingSize(doctor.name_en)} leading-snug font-bold text-neutral-950 [text-wrap:balance]`}
        style={{ fontFamily: enStack }}
      >
        {doctor.name_en}
      </h1>
      {doctor.degrees_en ? (
        <div className="mt-1 whitespace-pre-line text-[10.5px] leading-snug text-neutral-800">
          {doctor.degrees_en}
        </div>
      ) : null}
      {design !== "classic" && !hideSpecialty && doctor.specialty_en ? (
        <div
          className={`mt-0.5 text-[11px] leading-snug font-semibold ${
            design === "clean-split" ? "italic" : ""
          }`}
          style={{ color: brandColor }}
        >
          {doctor.specialty_en}
        </div>
      ) : null}
      {doctor.hospital_en ? (
        <div className="text-[10.5px] leading-snug text-neutral-800">{doctor.hospital_en}</div>
      ) : null}
      {doctor.doctor_description_en ? (
        <div className="mt-1 whitespace-pre-line text-[10px] leading-snug text-neutral-600">
          {doctor.doctor_description_en}
        </div>
      ) : null}
      {doctor.bmdc_no ? (
        <div className="mt-0.5 text-[10px] font-medium leading-snug text-neutral-700">
          BMDC no: {doctor.bmdc_no}
        </div>
      ) : null}
      {design === "classic" && !hideSpecialty && doctor.specialty_en ? (
        <div className="mt-0.5 text-[10.5px] leading-snug font-semibold text-neutral-800">
          {doctor.specialty_en}
        </div>
      ) : null}
    </div>
  );

  const renderClinicCenterLogo = (bordered = false) => (
    <div
      className={`flex w-[30mm] shrink-0 flex-col items-center justify-center px-2 py-2 text-center ${
        bordered ? "border-x border-black/20" : ""
      }`}
    >
      <BrandImage
        src={clinicArtwork(doctor.logo_url, "logo")}
        fallback={DEFAULT_CLINIC_LOGO}
        alt="Clinic logo"
        className="max-h-[14mm] max-w-[22mm] object-contain"
      />
      {doctor.clinic_name_en ? (
        <div className="mt-1 text-[8px] font-semibold leading-tight text-neutral-700">
          {doctor.clinic_name_en}
        </div>
      ) : null}
    </div>
  );

  const renderPersonalCenterLogo = (bordered = false) =>
    customLogo ? (
      <div
        className={`flex w-[26mm] shrink-0 items-center justify-center px-2 py-2 ${
          bordered ? "border-x border-black/20" : ""
        }`}
      >
        <BrandImage
          src={doctor.logo_url!}
          fallback={doctor.logo_url!}
          alt="Personal emblem"
          className="max-h-[15mm] max-w-[20mm] object-contain"
        />
      </div>
    ) : null;

  const renderHeader = () => {
    if (design === "clinical-table") {
      const centerNode = !isPersonal
        ? renderClinicCenterLogo(false)
        : renderPersonalCenterLogo(false);
      return (
        <div className="border-b-2 pb-1" style={{ borderColor: brandColor }}>
          <div className="flex items-stretch">
            {renderEnDoctorBlock(false)}
            {centerNode ? (
              centerNode
            ) : (
              <div className="w-px shrink-0 self-stretch bg-black/15" aria-hidden />
            )}
            {renderBnDoctorBlock(true)}
          </div>
        </div>
      );
    }

    if (design === "bilingual-badge") {
      const specBn = doctor.specialty_bn?.trim();
      const specEn = doctor.specialty_en?.trim();
      const hasBadge = Boolean(specBn || specEn);
      const centerMark = !isPersonal ? (
        <div className="mb-1.5 flex flex-col items-center text-center">
          <BrandImage
            src={clinicArtwork(doctor.logo_url, "logo")}
            fallback={DEFAULT_CLINIC_LOGO}
            alt="Clinic logo"
            className="max-h-[11mm] max-w-[20mm] object-contain"
          />
          {doctor.clinic_name_en ? (
            <div className="mt-0.5 text-[7.5px] font-semibold leading-tight text-neutral-600">
              {doctor.clinic_name_en}
            </div>
          ) : null}
        </div>
      ) : customLogo ? (
        <BrandImage
          src={doctor.logo_url!}
          fallback={doctor.logo_url!}
          alt="Personal emblem"
          className="mb-1.5 max-h-[11mm] max-w-[20mm] object-contain"
        />
      ) : null;

      return (
        <div className="border-b-2 pb-1" style={{ borderColor: brandColor }}>
          <div className="flex items-stretch">
            {renderBnDoctorBlock(false, hasBadge)}
            {hasBadge || centerMark ? (
              <div className="flex w-[35mm] shrink-0 self-stretch flex-col items-center justify-center px-2 py-2 text-center">
                {centerMark}
                {hasBadge ? (
                  <div
                    className="font-bn rounded-md border-2 px-2.5 py-1.5 text-[10px] font-bold leading-snug"
                    style={{ borderColor: brandColor, color: brandColor }}
                  >
                    <div>{specBn || specEn}</div>
                    {specBn && specEn ? (
                      <div className="mt-0.5 font-sans text-[8px] font-semibold leading-tight opacity-85">
                        {specEn}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="w-px shrink-0 self-stretch bg-black/15" aria-hidden />
            )}
            {renderEnDoctorBlock(true, hasBadge)}
          </div>
        </div>
      );
    }

    if (design === "clean-split") {
      const centerNode = !isPersonal
        ? renderClinicCenterLogo(false)
        : renderPersonalCenterLogo(false);
      return (
        <div className="border-b-2 border-black/85" style={{ backgroundColor: `${brandColor}16` }}>
          <div className="flex items-stretch justify-between gap-2">
            {renderBnDoctorBlock(false)}
            {centerNode}
            {renderEnDoctorBlock(true)}
          </div>
        </div>
      );
    }

    if (design === "modern-banner") {
      const ribbonText = [
        doctor.specialty_bn || doctor.specialty_en,
        doctor.specialty_bn && doctor.specialty_en ? doctor.specialty_en : "",
      ]
        .filter(Boolean)
        .join("   ·   ");
      const centerNode = !isPersonal
        ? renderClinicCenterLogo(false)
        : renderPersonalCenterLogo(false);
      return (
        <div>
          <div className="h-[4px] w-full" style={{ backgroundColor: brandColor }} />
          <div
            className="flex items-stretch"
            style={{
              background: `linear-gradient(135deg, ${brandColor}14 0%, #ffffff 50%, ${brandColor}16 100%)`,
            }}
          >
            {renderBnDoctorBlock(false, Boolean(ribbonText))}
            {centerNode}
            {renderEnDoctorBlock(true, Boolean(ribbonText))}
          </div>
          {ribbonText ? (
            <div
              className="font-bn px-3 py-1 text-center text-[11px] font-semibold tracking-wide text-white"
              style={{ backgroundColor: brandColor }}
            >
              {ribbonText}
            </div>
          ) : (
            <div className="h-px w-full" style={{ backgroundColor: `${brandColor}55` }} />
          )}
        </div>
      );
    }

    // Classic Original (Proprietary letterhead header)
    const centerNode = !isPersonal ? renderClinicCenterLogo(true) : renderPersonalCenterLogo(true);
    return (
      <div
        className="flex items-stretch border-b border-black/75"
        style={{ backgroundColor: `${brandColor}14` }}
      >
        {renderBnDoctorBlock(false)}
        {centerNode ? centerNode : <div className="w-px shrink-0 bg-black/25" aria-hidden />}
        {renderEnDoctorBlock(true)}
      </div>
    );
  };

  const renderPatientStrip = () => {
    const ageSex = `${rx.age || ""}${rx.sex ? ` / ${rx.sex}` : ""}`;

    if (design === "classic") {
      return (
        <div className="flex items-stretch border-b border-black/75 text-[11.5px]">
          <div className="grid min-w-0 flex-1 grid-cols-[1.25fr_1fr] gap-x-6 gap-y-1 px-3 py-2">
            <Row label="Name" value={rx.patient_name || ""} bold />
            <Row label="Age" value={ageSex} />
            <Row label="Mobile" value={rx.mobile || ""} />
            <Row label="Weight" value={rx.weight || ""} />
            <Row label="Date" value={formatRxDate(rx.visit_date)} />
          </div>
          {rx.patient_id ? (
            <div className="flex w-[44mm] shrink-0 flex-col items-center justify-center border-l border-black/60 px-2 py-1.5">
              <div className="mb-0.5 self-start text-[9px] font-semibold tracking-wide text-neutral-700">
                Patient ID:
              </div>
              <Barcode value={buildBarcodePayload(rx)} height={34} width={1.35} className="block" />
              <span className="mt-0.5 font-mono text-[10px] font-medium tracking-[0.15em] text-neutral-800">
                {rx.patient_id}
              </span>
            </div>
          ) : null}
        </div>
      );
    }

    const stripBorder =
      design === "clean-split"
        ? "border-b-2 border-black/85"
        : design === "modern-banner"
          ? "border-b border-black/30"
          : "border-b border-black/70";
    const stripBg = design === "modern-banner" ? `${brandColor}0c` : undefined;

    return (
      <div
        className={`flex items-stretch text-[11.5px] ${stripBorder}`}
        style={stripBg ? { backgroundColor: stripBg } : undefined}
      >
        <div className="min-w-0 flex-1 space-y-1 py-2 pl-5 pr-3">
          <div className="grid grid-cols-[1.5fr_0.9fr_1fr] gap-x-4">
            <div className="col-span-2 min-w-0">
              <Row label="Name" value={rx.patient_name || ""} bold />
            </div>
            <Row label="Date" value={formatRxDate(rx.visit_date)} />
          </div>
          <div className="grid grid-cols-[1.5fr_0.9fr_1fr] gap-x-4">
            <Row label="Age" value={ageSex} />
            <Row label="Weight" value={rx.weight || ""} />
            <Row label="Mobile" value={rx.mobile || ""} />
          </div>
        </div>
        {rx.patient_id ? (
          <div className="flex w-[44mm] shrink-0 flex-col items-center justify-center border-l border-black/45 py-1.5 pl-2 pr-4">
            <div className="mb-0.5 text-[9px] font-semibold tracking-wide text-neutral-600">
              Patient ID
            </div>
            <Barcode value={buildBarcodePayload(rx)} height={30} width={1.3} className="block" />
            <span className="mt-0.5 font-mono text-[9.5px] font-medium tracking-[0.16em] text-neutral-800">
              {rx.patient_id}
            </span>
          </div>
        ) : null}
      </div>
    );
  };

  const renderMedicines = () => {
    if (design === "clinical-table") {
      const fillerCount = Math.max(0, 6 - meds.length);
      return (
        <div className="flex-1">
          <table className="w-full border-collapse border border-black/75 text-[11.5px]">
            <thead>
              <tr
                className="font-bn border-b border-black/75 text-[11px]"
                style={{ backgroundColor: `${brandColor}16` }}
              >
                <th className="w-[49%] px-2 py-2 text-left font-bold">ঔষধের নাম (Medicine)</th>
                <th className="w-[6%] border-l border-black/50 px-1 py-2 text-center font-bold">
                  সকাল
                </th>
                <th className="w-[6%] border-l border-black/50 px-1 py-2 text-center font-bold">
                  দুপুর
                </th>
                <th className="w-[6%] border-l border-black/50 px-1 py-2 text-center font-bold">
                  রাত
                </th>
                <th className="w-[22%] border-l border-black/50 px-1.5 py-2 text-center font-bold">
                  খাবার
                </th>
                <th className="w-[11%] border-l border-black/50 px-1.5 py-2 text-center font-bold">
                  কতদিন
                </th>
              </tr>
            </thead>
            <tbody>
              {meds.map((m, i) => {
                const cells = parseDoseTriplet(m.dose);
                return (
                  <tr key={i} className="border-b border-black/35">
                    <td className="px-2.5 py-2 align-top">
                      <div className="font-semibold leading-snug break-words text-neutral-950">
                        {i + 1}.{" "}
                        {formatDosageForm(m.dosage_form)
                          ? `${formatDosageForm(m.dosage_form)} `
                          : ""}
                        {m.name}
                        {m.strength ? <span className="font-normal"> {m.strength}</span> : null}
                      </div>
                      {showMeta && (m.generic_name || m.manufacturer) ? (
                        <div className="mt-0.5 text-[10px] leading-snug break-words text-neutral-600">
                          {[m.generic_name, m.manufacturer].filter(Boolean).join(" · ")}
                        </div>
                      ) : null}
                      {!cells && m.dose ? (
                        <div className="font-bn mt-0.5 text-[11px] font-medium text-neutral-800">
                          {m.dose}
                        </div>
                      ) : null}
                    </td>
                    <td className="border-l border-black/30 px-1 py-2 text-center align-middle font-bn font-semibold">
                      {cells?.[0] ?? ""}
                    </td>
                    <td className="border-l border-black/30 px-1 py-2 text-center align-middle font-bn font-semibold">
                      {cells?.[1] ?? ""}
                    </td>
                    <td className="border-l border-black/30 px-1 py-2 text-center align-middle font-bn font-semibold">
                      {cells?.[2] ?? ""}
                    </td>
                    <td className="border-l border-black/30 px-2 py-2 text-center align-middle font-bn text-[11px] leading-snug break-words">
                      {m.instruction || ""}
                    </td>
                    <td className="border-l border-black/30 px-1.5 py-2 text-center align-middle font-bn text-[11px] font-medium leading-snug break-words">
                      {m.duration || ""}
                    </td>
                  </tr>
                );
              })}
              {Array.from({ length: fillerCount }).map((_, idx) => (
                <tr key={`empty-${idx}`} className="h-9 border-b border-black/20">
                  <td className="px-2.5" />
                  <td className="border-l border-black/20" />
                  <td className="border-l border-black/20" />
                  <td className="border-l border-black/20" />
                  <td className="border-l border-black/20" />
                  <td className="border-l border-black/20" />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    if (design === "modern-banner") {
      return (
        <div className="flex-1 space-y-3.5 text-[13px]">
          {meds.map((m, i) => (
            <div key={i} className="space-y-0.5">
              <div className="flex items-baseline gap-1.5 font-semibold text-neutral-950">
                <span className="w-5 shrink-0">{i + 1}.</span>
                <div className="min-w-0 flex-1 break-words">
                  {formatDosageForm(m.dosage_form) ? `${formatDosageForm(m.dosage_form)} ` : ""}
                  {m.name}
                  {m.strength ? <span className="font-normal"> {m.strength}</span> : null}
                </div>
              </div>
              {showMeta && (m.generic_name || m.manufacturer) ? (
                <div className="pl-6 text-[10.5px] leading-snug break-words text-neutral-600">
                  {m.generic_name ? <span>Generic: {m.generic_name}</span> : null}
                  {m.generic_name && m.manufacturer ? <span> · </span> : null}
                  {m.manufacturer ? <span>{m.manufacturer}</span> : null}
                </div>
              ) : null}
              {m.dose || m.instruction || m.duration ? (
                <div className="mt-1 grid grid-cols-[minmax(74px,1fr)_62mm] items-start gap-x-2 pl-6 font-bn text-[12px]">
                  <div className="flex min-w-0 items-start gap-1.5">
                    <span className="shrink-0 font-medium leading-snug text-neutral-900">
                      {m.dose || ""}
                    </span>
                    {m.dose && (m.instruction || m.duration) ? (
                      <span className="mt-[0.65em] min-w-[14px] flex-1 border-b border-dotted border-black/45" />
                    ) : null}
                  </div>
                  <div className="flex min-w-0 items-start gap-1.5">
                    {m.instruction ? (
                      <span className="leading-snug text-neutral-700">{m.instruction}</span>
                    ) : null}
                    {m.duration ? (
                      <span className="mt-[0.65em] min-w-[12px] flex-1 border-b border-dotted border-black/45" />
                    ) : null}
                    {m.duration ? (
                      <span className="shrink-0 font-medium leading-snug text-neutral-800">
                        {m.duration}
                      </span>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      );
    }

    // Standard aligned tracks for classic, bilingual-badge, clean-split
    return (
      <div className="flex-1 space-y-3.5 text-[13px]">
        {meds.map((m, i) => (
          <div key={i} className="space-y-0.5">
            <div className="flex items-baseline gap-1.5 font-semibold text-neutral-950">
              <span className="w-5 shrink-0">{i + 1}.</span>
              <div className="min-w-0 flex-1 break-words">
                {formatDosageForm(m.dosage_form) ? `${formatDosageForm(m.dosage_form)} ` : ""}
                {m.name}
                {m.strength ? <span className="font-normal"> {m.strength}</span> : null}
              </div>
            </div>
            {showMeta && (m.generic_name || m.manufacturer) ? (
              <div className="pl-6 text-[10.5px] leading-snug break-words text-neutral-600">
                {m.generic_name ? <span>Generic: {m.generic_name}</span> : null}
                {m.generic_name && m.manufacturer ? <span> · </span> : null}
                {m.manufacturer ? <span>{m.manufacturer}</span> : null}
              </div>
            ) : null}
            {m.dose || m.instruction || m.duration ? (
              <div className="mt-1 grid grid-cols-[minmax(0,1fr)_48mm_19mm] items-baseline gap-x-2.5 pl-6 font-bn text-[12px]">
                <div className="min-w-0 font-medium tracking-wide text-neutral-900">
                  {m.dose || ""}
                </div>
                <div className="leading-snug break-words text-neutral-700">
                  {m.instruction || ""}
                </div>
                <div className="text-right font-medium text-neutral-800">{m.duration || ""}</div>
              </div>
            ) : null}
          </div>
        ))}
      </div>
    );
  };

  const rawChamberName = (doctor.chamber_name_bn ?? "").trim();
  const primaryChamberName = isPersonal
    ? rawChamberName || "চেম্বারঃ"
    : rawChamberName || (doctor.clinic_name_en ?? "").trim();
  const splitSubTitle = isPersonal
    ? /^চেম্বার[ঃ:]?$/i.test(rawChamberName)
      ? ""
      : rawChamberName
    : primaryChamberName;
  const primaryAddress = doctor.chamber_address_bn || (!isPersonal ? doctor.clinic_address_en : "");
  const phoneList = Array.from(
    new Set(
      [doctor.appointment_phone, doctor.chamber_mobile].map((s) => s?.trim()).filter(Boolean),
    ),
  );
  const hasSecondChamber = Boolean(doctor.chamber2_name_bn?.trim());

  const renderSecondChamber = (compact = false) =>
    hasSecondChamber ? (
      <div
        className={`font-bn text-[10px] leading-snug text-neutral-700 ${compact ? "mt-1 border-t border-black/15 pt-1" : "mt-1"}`}
      >
        <span className="font-bold text-neutral-900">২য় চেম্বার:</span> {doctor.chamber2_name_bn}
        {doctor.chamber2_address_bn ? `, ${doctor.chamber2_address_bn}` : ""}
        {doctor.chamber2_visit_time_bn ? ` · ${doctor.chamber2_visit_time_bn}` : ""}
        {doctor.chamber2_mobile ? ` · ${doctor.chamber2_mobile}` : ""}
      </div>
    ) : null;

  const renderSignature = () =>
    doctor.show_doctor_in_footer && (doctor.name_en || doctor.name_bn) ? (
      <div className="shrink-0 text-center">
        <div className="mb-1 h-4" aria-hidden />
        <div className="min-w-[46mm] border-t border-black/55 px-2 pt-0.5 text-[9.5px] font-medium text-neutral-800">
          {doctor.name_en || doctor.name_bn}
        </div>
      </div>
    ) : null;

  const renderFooter = () => {
    const hasHoursBlock = Boolean(doctor.visit_time_bn || offDay || phoneList.length > 0);
    const hasChamberBlock = Boolean(primaryChamberName || primaryAddress || contactLine);

    if (!hasChamberBlock && !hasHoursBlock && !hasSecondChamber && !doctor.footer_note_bn) {
      return null;
    }

    // Design 3: Clean Split — Solid dark/accent pill headers on full-bleed cool slate strip (Photo 3 style)
    if (design === "clean-split") {
      return (
        <div
          className="border-t-2 border-black/85 text-[11px]"
          style={{ backgroundColor: `${brandColor}12` }}
        >
          <div className="grid grid-cols-[1.2fr_1fr] items-center gap-6 px-6 pt-2.5 pb-3.5 text-center">
            <div className="min-w-0">
              {hasChamberBlock ? (
                <>
                  <span
                    className="font-bn inline-block rounded-full px-3.5 py-0.5 text-[10.5px] font-bold leading-tight text-white"
                    style={{ backgroundColor: brandColor }}
                  >
                    চেম্বারঃ
                  </span>
                  {splitSubTitle ? (
                    <div className="font-bn mt-1 text-[14px] font-bold leading-tight text-neutral-950">
                      {splitSubTitle}
                    </div>
                  ) : null}
                  {primaryAddress ? (
                    <div className="font-bn mt-0.5 leading-snug text-neutral-800">
                      {primaryAddress}
                    </div>
                  ) : null}
                  {contactLine ? (
                    <div className="mt-0.5 text-[9.5px] text-neutral-600">{contactLine}</div>
                  ) : null}
                </>
              ) : null}
            </div>

            {hasHoursBlock ? (
              <div className="min-w-0">
                <span
                  className="font-bn inline-block rounded-full px-3.5 py-0.5 text-[10.5px] font-bold leading-tight text-white"
                  style={{ backgroundColor: brandColor }}
                >
                  সাক্ষাতের সময়
                </span>
                {doctor.visit_time_bn ? (
                  <div className="font-bn mt-1 text-[11px] leading-snug text-neutral-900">
                    {doctor.visit_time_bn}
                  </div>
                ) : null}
                {offDay ? (
                  <div className="font-bn mt-0.5 text-[10.5px] text-neutral-700">{offDay}</div>
                ) : null}
                {phoneList.length > 0 ? (
                  <div className="mt-0.5 font-bn text-[11px] font-bold tracking-tight text-neutral-950">
                    সিরিয়াল: {phoneList.join(", ")}
                  </div>
                ) : null}
              </div>
            ) : (
              <div />
            )}
          </div>
          {hasSecondChamber ? (
            <div className="border-t border-black/15 px-5 py-1 text-center">
              {renderSecondChamber()}
            </div>
          ) : null}
        </div>
      );
    }

    // Design 2: Bilingual Badge — Centered offset-print letterhead footer (Photo 4 style)
    if (design === "bilingual-badge") {
      return (
        <div
          className="border-t-2 px-5 pt-2.5 pb-3 text-center text-[10.5px]"
          style={{ borderColor: brandColor }}
        >
          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5">
            {!isPersonal ? (
              <BrandImage
                src={clinicArtwork(doctor.logo_url, "logo")}
                fallback={DEFAULT_CLINIC_LOGO}
                alt=""
                className="h-6 w-6 shrink-0 object-contain"
              />
            ) : null}
            {primaryChamberName ? (
              <span
                className="font-bn text-[14.5px] font-bold leading-tight"
                style={{ color: brandColor }}
              >
                {primaryChamberName}
              </span>
            ) : null}
            {!isPersonal && doctor.clinic_name_en && doctor.chamber_name_bn ? (
              <span className="text-[10.5px] font-medium text-neutral-600">
                ({doctor.clinic_name_en})
              </span>
            ) : null}
          </div>
          {primaryAddress || contactLine ? (
            <div className="font-bn mt-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 leading-snug text-neutral-800">
              {primaryAddress ? <span>{primaryAddress}</span> : null}
              {contactLine ? (
                <span className="font-sans text-[9.5px] text-neutral-600">{contactLine}</span>
              ) : null}
            </div>
          ) : null}
          {phoneList.length > 0 || doctor.visit_time_bn || offDay ? (
            <div className="font-bn mt-0.5 flex flex-wrap items-center justify-center gap-x-3.5 gap-y-0.5 leading-snug text-neutral-800">
              {phoneList.length > 0 ? (
                <span className="font-semibold text-neutral-950">
                  সিরিয়াল: {phoneList.join(", ")}
                </span>
              ) : null}
              {doctor.visit_time_bn ? <span>সময়: {doctor.visit_time_bn}</span> : null}
              {offDay ? <span className="text-neutral-600">{offDay}</span> : null}
            </div>
          ) : null}
          {renderSecondChamber(true)}
        </div>
      );
    }

    // Design 5: Clinical Table — Full-bleed hospital slip footer
    if (design === "clinical-table") {
      return (
        <div
          className="border-t-2 border-black/75 text-[10.5px]"
          style={{ borderTopColor: brandColor }}
        >
          <div className="grid grid-cols-[1fr_62mm] items-stretch divide-x divide-black/55">
            <div className="min-w-0 py-2.5 pb-3 pl-5 pr-3">
              <div className="flex items-start gap-2">
                {!isPersonal ? (
                  <BrandImage
                    src={clinicArtwork(doctor.logo_url, "logo")}
                    fallback={DEFAULT_CLINIC_LOGO}
                    alt=""
                    className="h-7 w-7 shrink-0 object-contain"
                  />
                ) : null}
                <div className="min-w-0">
                  {primaryChamberName ? (
                    <div
                      className="font-bn text-[13px] font-bold leading-tight"
                      style={{ color: brandColor }}
                    >
                      {primaryChamberName}
                    </div>
                  ) : null}
                  {primaryAddress ? (
                    <div className="font-bn mt-0.5 leading-snug text-neutral-800">
                      {primaryAddress}
                    </div>
                  ) : null}
                  {contactLine ? (
                    <div className="mt-0.5 text-[9.5px] text-neutral-600">{contactLine}</div>
                  ) : null}
                </div>
              </div>
              {renderSecondChamber(true)}
            </div>

            <div className="flex flex-col justify-center space-y-0.5 py-2.5 pb-3 pl-3 pr-5 text-left">
              {appointmentPhone ? (
                <div className="font-bn text-[10.5px]">
                  <span className="font-semibold text-neutral-700">সিরিয়াল:</span>{" "}
                  <span className="font-bold text-neutral-950">{appointmentPhone}</span>
                </div>
              ) : null}
              {doctor.chamber_mobile && doctor.chamber_mobile !== appointmentPhone ? (
                <div className="font-bn text-[10px]">
                  <span className="font-semibold text-neutral-700">চেম্বার:</span>{" "}
                  <span className="text-neutral-900">{doctor.chamber_mobile}</span>
                </div>
              ) : null}
              {doctor.visit_time_bn ? (
                <div className="font-bn text-[10.5px] leading-snug text-neutral-800">
                  <span className="font-semibold text-neutral-700">সময়:</span>{" "}
                  {doctor.visit_time_bn}
                </div>
              ) : null}
              {offDay ? (
                <div className="font-bn text-[10px] text-neutral-600">বন্ধ: {offDay}</div>
              ) : null}
            </div>
          </div>
        </div>
      );
    }

    // Design 4: Modern Banner — Solid full-bleed top rule with light wash institutional footer
    if (design === "modern-banner") {
      return (
        <div className="border-t-[2.5px] text-[10.5px]" style={{ borderTopColor: brandColor }}>
          <div
            className="grid grid-cols-[1fr_64mm] items-center gap-4 px-5 py-2.5 pb-3"
            style={{ backgroundColor: `${brandColor}0a` }}
          >
            <div className="min-w-0">
              <div className="flex items-start gap-2">
                {!isPersonal ? (
                  <BrandImage
                    src={clinicArtwork(doctor.logo_url, "logo")}
                    fallback={DEFAULT_CLINIC_LOGO}
                    alt=""
                    className="mt-0.5 h-7 w-7 shrink-0 object-contain"
                  />
                ) : null}
                <div className="min-w-0">
                  {primaryChamberName ? (
                    <div
                      className="font-bn text-[13.5px] font-bold leading-tight"
                      style={{ color: brandColor }}
                    >
                      {primaryChamberName}
                    </div>
                  ) : null}
                  {!isPersonal && doctor.clinic_name_en && doctor.chamber_name_bn ? (
                    <div className="text-[9.5px] font-medium leading-tight text-neutral-600">
                      {doctor.clinic_name_en}
                    </div>
                  ) : null}
                  {primaryAddress ? (
                    <div className="font-bn mt-0.5 leading-snug text-neutral-700">
                      {primaryAddress}
                    </div>
                  ) : null}
                  {contactLine ? (
                    <div className="mt-0.5 text-[9.5px] text-neutral-600">{contactLine}</div>
                  ) : null}
                </div>
              </div>
              {renderSecondChamber(true)}
            </div>

            <div className="border-l border-black/20 pl-3 text-right leading-snug">
              {phoneList.length > 0 ? (
                <div className="font-bn">
                  <span className="text-neutral-600">সিরিয়াল: </span>
                  <span className="font-bold text-neutral-950">{phoneList.join(", ")}</span>
                </div>
              ) : null}
              {doctor.visit_time_bn ? (
                <div className="font-bn mt-0.5 text-neutral-800">{doctor.visit_time_bn}</div>
              ) : null}
              {offDay ? <div className="font-bn text-[10px] text-neutral-600">{offDay}</div> : null}
            </div>
          </div>
        </div>
      );
    }

    // Design 1: Classic Original (User Proprietary Niramoy Boxed Chamber Footer)
    const classicTitle = !isPersonal
      ? (doctor.clinic_name_en || rawChamberName).trim()
      : rawChamberName || "চেম্বারঃ";
    const classicAddress = !isPersonal
      ? (doctor.clinic_address_en || doctor.chamber_address_bn || "").trim()
      : (doctor.chamber_address_bn || "").trim();
    const classicEmail = !isPersonal ? (doctor.clinic_email ?? "").trim() : "";
    const classicSite = !isPersonal
      ? (doctor.clinic_website ?? "")
          .trim()
          .replace(/^https?:\/\//i, "")
          .replace(/\/+$/, "")
      : "";

    return (
      <div className="mt-2 border border-black/75 bg-white text-[10.5px]">
        <div className="grid grid-cols-[1fr_46mm] items-stretch">
          <div className="min-w-0 px-3 py-2">
            <div className="flex items-center gap-2.5">
              {!isPersonal ? (
                <BrandImage
                  src={clinicArtwork(doctor.logo_url, "logo")}
                  fallback={DEFAULT_CLINIC_LOGO}
                  alt=""
                  className="h-8 w-8 shrink-0 object-contain"
                />
              ) : null}
              <div className="min-w-0">
                {classicTitle ? (
                  <div className="font-bn text-[10.5px] font-bold leading-snug text-neutral-950">
                    {!isPersonal && doctor.clinic_name_en
                      ? classicTitle.toUpperCase()
                      : classicTitle}
                  </div>
                ) : null}
              </div>
            </div>
            {classicAddress ? (
              <div className="font-bn mt-1 leading-snug text-neutral-700">{classicAddress}</div>
            ) : null}
            {classicEmail || classicSite ? (
              <div className="mt-0.5 flex flex-wrap gap-x-3 text-[9.5px] text-neutral-600">
                {classicEmail ? <span>{classicEmail}</span> : null}
                {classicSite ? <span>{classicSite}</span> : null}
              </div>
            ) : null}
            {renderSecondChamber(true)}
          </div>

          <div className="flex flex-col items-center justify-center border-l border-black/45 px-3 py-2 text-center leading-snug">
            {appointmentPhone ? (
              <>
                <div className="font-bn text-[9.5px] text-neutral-700">সিরিয়াল ও অ্যাপয়েন্টমেন্ট</div>
                <div className="mt-0.5 text-[15.5px] font-bold tracking-tight text-neutral-950">
                  {appointmentPhone}
                </div>
              </>
            ) : null}
            {doctor.chamber_mobile && doctor.chamber_mobile !== appointmentPhone ? (
              <div className="font-bn mt-0.5 text-[9.5px] text-neutral-600">
                চেম্বার: {doctor.chamber_mobile}
              </div>
            ) : null}
            {doctor.visit_time_bn || offDay ? (
              <div className="font-bn mt-1 text-[9px] leading-tight text-neutral-600">
                {[doctor.visit_time_bn, offDay].filter(Boolean).join(" · ")}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    );
  };

  const sidebarTint =
    design === "clean-split"
      ? `${brandColor}12`
      : design === "bilingual-badge" || design === "clinical-table"
        ? "#ffffff"
        : `${brandColor}0e`;

  const sidebarDividerClass =
    design === "clean-split"
      ? "border-r-2 border-black/80"
      : design === "modern-banner"
        ? "border-r border-black/25"
        : "border-r border-black/60";

  const bodyBottomClass = "";

  const mainFrameClass =
    design === "classic" ? "flex flex-1 flex-col border border-black/75" : "flex flex-1 flex-col";

  const mainFrameStyle = undefined;

  const rxSymbolSize = design === "clinical-table" ? 28 : design === "clean-split" ? 38 : 34;
  const rxSymbolColor =
    design === "modern-banner" || design === "clinical-table" ? brandColor : "#111827";

  return (
    <div
      className={`rx-pad rx-print shadow-lg ${className ?? ""}`}
      style={
        {
          "--font-bn": bnStack,
          "--font-bn-serif": bnStack,
          fontFamily: `${enStack}, ${bnStack}`,
        } as CSSProperties
      }
    >
      <div className={`flex flex-1 flex-col ${isClassic ? "p-[3mm]" : ""}`}>
        <div className={mainFrameClass} style={mainFrameStyle}>
          {renderHeader()}
          {renderPatientStrip()}

          {/* Body: sidebar + Rx pane */}
          <div className={`relative flex flex-1 ${bodyBottomClass}`}>
            <aside
              className={`rx-sidebar relative z-10 w-[27%] space-y-3 text-[11.5px] ${isClassic ? "p-3" : "py-3.5 pl-5 pr-3"} ${sidebarDividerClass}`}
              style={{ backgroundColor: sidebarTint }}
            >
              <div>
                <div className="text-[10.5px] font-bold tracking-wider text-neutral-700">C/C</div>
                <div className="mt-0.5 min-h-[40px] whitespace-pre-wrap leading-snug text-neutral-900">
                  {rx.cc || ""}
                </div>
              </div>
              <div>
                <div className="text-[10.5px] font-bold tracking-wider text-neutral-700">O/E</div>
                <div className="mt-0.5 space-y-0.5 leading-snug text-neutral-900">
                  <div>BP: {rx.bp || ""}</div>
                  <div>Pulse: {rx.pulse || ""}</div>
                  <div>Temp: {rx.temp || ""}</div>
                  {rx.oe_notes ? <div className="whitespace-pre-wrap">{rx.oe_notes}</div> : null}
                </div>
              </div>
              {rx.diagnosis ? (
                <div>
                  <div className="text-[10.5px] font-bold tracking-wider text-neutral-700">Dx</div>
                  <div className="mt-0.5 whitespace-pre-wrap leading-snug text-neutral-900">
                    {rx.diagnosis}
                  </div>
                </div>
              ) : null}
              {rx.drug_history ? (
                <div>
                  <div className="text-[10.5px] font-bold tracking-wider text-neutral-700">D/H</div>
                  <div className="mt-0.5 whitespace-pre-wrap leading-snug text-neutral-900">
                    {rx.drug_history}
                  </div>
                </div>
              ) : null}
              <div>
                <div className="text-[10.5px] font-bold tracking-wider text-neutral-700">Inv</div>
                <div className="mt-0.5 min-h-[28px] whitespace-pre-wrap leading-snug text-neutral-900">
                  {rx.inv || ""}
                </div>
              </div>
            </aside>

            <section
              className={`relative z-10 flex min-w-0 flex-1 flex-col ${isClassic ? "p-4" : "py-4 pl-4 pr-5"}`}
            >
              <RxWatermark
                variant={doctor.watermark as WatermarkVariant | undefined}
                customUrl={doctor.watermark_url}
                opacity={design === "classic" ? 0.14 : design === "clinical-table" ? 0.06 : 0.09}
                size={360}
              />
              <div className="relative z-10 flex flex-1 flex-col">
                <div className={design === "clinical-table" ? "mb-2.5" : "mb-2"} aria-hidden>
                  <RxSymbol size={rxSymbolSize} color={rxSymbolColor} />
                </div>

                {renderMedicines()}

                {rx.advice ? (
                  design === "classic" ? (
                    <div className="mt-3 font-bn text-[11.5px] leading-relaxed text-neutral-900">
                      <span className="font-bold text-neutral-950">Advice: </span>
                      <span className="whitespace-pre-wrap">{rx.advice}</span>
                    </div>
                  ) : (
                    <div className="mt-4 border-t border-black/15 pt-2.5 text-[11.5px]">
                      <div className="mb-0.5 text-[11px] font-bold text-neutral-800">Advice</div>
                      <div className="font-bn whitespace-pre-wrap leading-relaxed text-neutral-900">
                        {rx.advice}
                      </div>
                    </div>
                  )
                ) : null}

                <div className="mt-auto space-y-1.5 pt-3">
                  {doctor.footer_note_bn ? (
                    <div className="font-bn text-[10.5px] font-medium text-neutral-700">
                      {doctor.footer_note_bn}
                    </div>
                  ) : null}
                  <div className="flex items-end justify-between gap-4">
                    {doctor.followup_text_bn || rx.followup_days ? (
                      <div className="font-bn text-[12px] text-neutral-900">
                        পরবর্তী{" "}
                        <span className="inline-block min-w-[28px] border-b border-dotted border-black/80 px-1.5 pb-[1px] text-center font-semibold">
                          {rx.followup_days || ""}
                        </span>{" "}
                        {doctor.followup_text_bn || "দিন পর ব্যবস্থাপত্র সহ দেখা করবেন"}।
                      </div>
                    ) : (
                      <div />
                    )}
                    {renderSignature()}
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>

        {renderFooter()}
      </div>
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className="flex min-w-0 items-baseline gap-1">
      <span className="shrink-0 font-semibold text-neutral-600">{label}:</span>
      <span className={`truncate text-neutral-950 ${bold ? "font-semibold" : ""}`}>{value}</span>
    </div>
  );
}
