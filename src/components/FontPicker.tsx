import { Check } from "lucide-react";
import {
  BN_FONTS,
  DEFAULT_BN_FONT,
  DEFAULT_EN_FONT,
  EN_FONTS,
  type FontOption,
} from "@/lib/rx-fonts";

type Props = {
  bnFont?: string | null;
  enFont?: string | null;
  onChangeBn: (id: string) => void;
  onChangeEn: (id: string) => void;
};

/** Interactive visual font selector for choosing offline-ready Bengali & English prescription fonts. */
export function FontPicker({ bnFont, enFont, onChangeBn, onChangeEn }: Props) {
  const activeBn = bnFont?.trim() || DEFAULT_BN_FONT;
  const activeEn = enFont?.trim() || DEFAULT_EN_FONT;

  return (
    <div className="space-y-4">
      <FontGroup
        title={`Bengali font (${BN_FONTS.length} styles)`}
        options={BN_FONTS}
        activeId={activeBn}
        onPick={onChangeBn}
      />
      <FontGroup
        title={`English font (${EN_FONTS.length} styles)`}
        options={EN_FONTS}
        activeId={activeEn}
        onPick={onChangeEn}
      />
    </div>
  );
}

function FontGroup({
  title,
  options,
  activeId,
  onPick,
}: {
  title: string;
  options: FontOption[];
  activeId: string;
  onPick: (id: string) => void;
}) {
  return (
    <div>
      <div className="mb-1.5 text-xs font-medium text-muted-foreground">{title}</div>
      <div className="grid max-h-60 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
        {options.map((font) => {
          const active = activeId === font.id;
          return (
            <button
              key={font.id}
              type="button"
              onClick={() => onPick(font.id)}
              className={`rounded-md border px-3 py-2 text-left transition ${
                active ? "border-primary bg-primary/5 ring-1 ring-primary/30" : "hover:bg-muted/50"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-semibold text-foreground">{font.label}</span>
                {active ? <Check className="h-3.5 w-3.5 shrink-0 text-primary" /> : null}
              </div>
              <div className="text-[11px] text-muted-foreground">{font.styleTag}</div>
              <div
                className="mt-1 truncate text-sm text-foreground"
                style={{ fontFamily: font.family }}
              >
                {font.sample}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
