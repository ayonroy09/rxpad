import asclepiusWatermark from "@/assets/watermarks/asclepius.webp";
import caduceusWatermark from "@/assets/watermarks/caduceus.webp";
import heartWatermark from "@/assets/watermarks/heart.webp";
import mortarWatermark from "@/assets/watermarks/mortar.webp";
import pillsWatermark from "@/assets/watermarks/pills.webp";
import stethoscopeWatermark from "@/assets/watermarks/stethoscope.webp";
import brainWatermark from "@/assets/watermarks/brain.webp";
import psychologyWatermark from "@/assets/watermarks/psychology.webp";
import lungsWatermark from "@/assets/watermarks/lungs.webp";
import kidneyWatermark from "@/assets/watermarks/kidney.webp";
import toothWatermark from "@/assets/watermarks/tooth.webp";
import eyeWatermark from "@/assets/watermarks/eye.webp";
import boneWatermark from "@/assets/watermarks/bone.webp";
import dnaWatermark from "@/assets/watermarks/dna.webp";
import microscopeWatermark from "@/assets/watermarks/microscope.webp";
import syringeWatermark from "@/assets/watermarks/syringe.webp";

import { DEFAULT_CLINIC_WATERMARK, clinicArtwork } from "@/lib/branding-assets";
import { BrandImage } from "@/components/BrandImage";
export type WatermarkVariant =
  | "none"
  | "stethoscope"
  | "pills"
  | "heart"
  | "asclepius"
  | "mortar"
  | "caduceus"
  | "brain"
  | "psychology"
  | "lungs"
  | "kidney"
  | "tooth"
  | "eye"
  | "bone"
  | "dna"
  | "microscope"
  | "syringe";

export const WATERMARK_OPTIONS: { value: WatermarkVariant; label: string }[] = [
  { value: "none", label: "None" },
  { value: "stethoscope", label: "Stethoscope" },
  { value: "pills", label: "Pills" },
  { value: "heart", label: "Heart + Pulse" },
  { value: "asclepius", label: "Rod of Asclepius" },
  { value: "caduceus", label: "Caduceus" },
  { value: "mortar", label: "Mortar & Pestle" },
  { value: "brain", label: "Brain" },
  { value: "psychology", label: "Psychology" },
  { value: "lungs", label: "Lungs" },
  { value: "kidney", label: "Kidney" },
  { value: "tooth", label: "Tooth" },
  { value: "eye", label: "Eye" },
  { value: "bone", label: "Bone" },
  { value: "dna", label: "DNA" },
  { value: "microscope", label: "Microscope" },
  { value: "syringe", label: "Syringe" },
];

const WATERMARK_IMAGES: Record<Exclude<WatermarkVariant, "none">, string> = {
  stethoscope: stethoscopeWatermark,
  pills: pillsWatermark,
  heart: heartWatermark,
  asclepius: asclepiusWatermark,
  caduceus: caduceusWatermark,
  mortar: mortarWatermark,
  brain: brainWatermark,
  psychology: psychologyWatermark,
  lungs: lungsWatermark,
  kidney: kidneyWatermark,
  tooth: toothWatermark,
  eye: eyeWatermark,
  bone: boneWatermark,
  dna: dnaWatermark,
  microscope: microscopeWatermark,
  syringe: syringeWatermark,
};

type Props = {
  variant: WatermarkVariant | string | null | undefined;
  customUrl?: string | null;
  /** size in px */
  size?: number;
  opacity?: number;
  className?: string;
};

export function RxWatermark({ variant, customUrl, size = 460, opacity = 0.28, className }: Props) {
  if (!variant || variant === "none") return null;
  const src =
    variant === "custom"
      ? clinicArtwork(customUrl, "watermark")
      : WATERMARK_IMAGES[variant as Exclude<WatermarkVariant, "none">];
  if (!src) return null;

  const isCustom = variant === "custom";

  return (
    <div
      aria-hidden
      className={`rx-watermark pointer-events-none ${className ?? ""}`}
      style={{
        position: "absolute",
        top: 0,
        right: 0,
        bottom: 0,
        left: isCustom ? "28%" : 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: isCustom ? "18px" : "10px",
        overflow: "hidden",
        zIndex: 0,
        WebkitPrintColorAdjust: "exact",
        printColorAdjust: "exact",
      }}
    >
      <BrandImage
        src={src}
        fallback={isCustom ? DEFAULT_CLINIC_WATERMARK : src}
        alt=""
        width={size}
        height={size}
        decoding="sync"
        className="rx-watermark-image"
        style={{
          width: isCustom ? "100%" : `min(${size}px, 100%)`,
          height: isCustom ? "100%" : `min(${size}px, 100%)`,
          maxWidth: isCustom ? `${size}px` : "100%",
          maxHeight: isCustom ? `${size}px` : "100%",
          objectFit: "contain",
          objectPosition: "center",
          opacity,
          WebkitPrintColorAdjust: "exact",
          printColorAdjust: "exact",
        }}
      />
    </div>
  );
}
