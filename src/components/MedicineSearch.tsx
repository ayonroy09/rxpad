import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, LoaderCircle, Search } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { searchMedicines } from "@/lib/catalog.functions";
import type { Medicine, MedicineCatalogItem } from "@/lib/rx-types";

type Suggestion = Medicine & {
  key: string;
  origin: "catalog" | "recent";
  source_name?: string;
};

type Props = {
  value: Medicine;
  recentMedicines: Medicine[];
  onChange: (medicine: Medicine) => void;
};

const normalize = (value?: string) => (value ?? "").trim().toLocaleLowerCase();

function medicineKey(medicine: Medicine) {
  return [
    medicine.name,
    medicine.generic_name,
    medicine.strength,
    medicine.dosage_form,
    medicine.manufacturer,
  ]
    .map(normalize)
    .join("|");
}

function searchableText(medicine: Medicine) {
  return [
    medicine.name,
    medicine.generic_name,
    medicine.strength,
    medicine.dosage_form,
    medicine.manufacturer,
  ]
    .filter(Boolean)
    .join(" ")
    .toLocaleLowerCase();
}

function rankSuggestion(suggestion: Suggestion, term: string) {
  const brand = normalize(suggestion.name);
  const generic = normalize(suggestion.generic_name);
  if (brand === term) return 0;
  if (brand.startsWith(term)) return 1;
  if (generic === term) return 2;
  if (generic.startsWith(term)) return 3;
  if (brand.includes(term)) return 4;
  if (generic.includes(term)) return 5;
  return 6;
}

export function MedicineSearch({ value, recentMedicines, onChange }: Props) {
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [catalogHits, setCatalogHits] = useState<MedicineCatalogItem[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const term = normalize(value.name);
  const lookup = useServerFn(searchMedicines);

  useEffect(() => {
    if (!open || term.length < 2) {
      setCatalogHits([]);
      setCatalogLoading(false);
      return;
    }

    let current = true;
    const timer = window.setTimeout(async () => {
      setCatalogLoading(true);
      // PostgREST's `or` filter uses commas and parentheses as syntax. Removing
      // those characters keeps a medicine name from changing the filter shape.
      const query = term
        .replace(/[%_,()]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (!query) {
        if (current) setCatalogLoading(false);
        return;
      }

      // The lookup runs on the server: it checks the stored catalogue first and
      // quietly fetches the medicine from MedEx when it is not stored yet.
      let data: MedicineCatalogItem[] = [];
      try {
        data = (await lookup({ data: { term: query } })) as MedicineCatalogItem[];
      } catch {
        data = [];
      }

      if (!current) return;
      setCatalogLoading(false);
      setCatalogHits(data ?? []);
    }, 180);

    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [open, term, lookup]);

  const suggestions = useMemo(() => {
    const recent: Suggestion[] = recentMedicines
      .filter((medicine) => !term || searchableText(medicine).includes(term))
      .slice(0, 12)
      .map((medicine) => ({
        ...medicine,
        key: `recent:${medicineKey(medicine)}`,
        origin: "recent",
      }));

    const catalog: Suggestion[] = catalogHits.map((item) => ({
      catalog_id: item.id,
      name: item.brand_name,
      generic_name: item.generic_name,
      strength: item.strength,
      dosage_form: item.dosage_form,
      manufacturer: item.manufacturer,
      key: `catalog:${item.id}`,
      origin: "catalog",
      source_name: item.source_name,
    }));

    const seen = new Set<string>();
    return [...catalog, ...recent]
      .filter((suggestion) => {
        const key = medicineKey(suggestion);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => rankSuggestion(a, term) - rankSuggestion(b, term))
      .slice(0, 12);
  }, [catalogHits, recentMedicines, term]);

  useEffect(() => {
    setActiveIndex(0);
  }, [term, suggestions.length]);

  const pick = (suggestion: Suggestion) => {
    onChange({
      ...value,
      catalog_id: suggestion.catalog_id,
      name: suggestion.name,
      generic_name: suggestion.generic_name ?? "",
      manufacturer: suggestion.manufacturer ?? "",
      dosage_form: suggestion.dosage_form ?? "",
      strength: suggestion.strength ?? "",
    });
    setOpen(false);
  };

  const updateName = (name: string) => {
    onChange({
      ...value,
      catalog_id: undefined,
      name,
      generic_name: "",
      manufacturer: "",
      dosage_form: "",
      strength: "",
    });
    setOpen(true);
  };

  return (
    <div className="relative" ref={rootRef}>
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={value.name}
          aria-label="Medicine name search"
          onChange={(event) => updateName(event.target.value)}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 120)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" && suggestions.length) {
              event.preventDefault();
              setOpen(true);
              setActiveIndex((index) => (index + 1) % suggestions.length);
            } else if (event.key === "ArrowUp" && suggestions.length) {
              event.preventDefault();
              setOpen(true);
              setActiveIndex((index) => (index - 1 + suggestions.length) % suggestions.length);
            } else if (event.key === "Enter" && open && suggestions[activeIndex]) {
              event.preventDefault();
              pick(suggestions[activeIndex]);
            } else if (event.key === "Escape") {
              setOpen(false);
            }
          }}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-activedescendant={
            open && suggestions[activeIndex] ? `${listboxId}-${activeIndex}` : undefined
          }
          autoComplete="off"
          className="w-full rounded-md border bg-background py-1.5 pl-8 pr-8 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          placeholder="Type brand, generic, or company…"
        />
        {catalogLoading ? (
          <LoaderCircle className="absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
        ) : null}
      </div>

      {open && (suggestions.length > 0 || term.length > 0) ? (
        <div
          id={listboxId}
          role="listbox"
          className="absolute z-30 mt-1 max-h-72 w-full overflow-auto rounded-md border bg-popover shadow-lg"
        >
          {suggestions.length ? (
            suggestions.map((suggestion, index) => (
              <button
                id={`${listboxId}-${index}`}
                key={suggestion.key}
                type="button"
                role="option"
                aria-selected={index === activeIndex}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => pick(suggestion)}
                className={`flex w-full items-start gap-2 border-b px-3 py-2 text-left last:border-0 ${
                  index === activeIndex ? "bg-accent" : "hover:bg-accent/60"
                }`}
              >
                <Check
                  className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${index === activeIndex ? "opacity-100" : "opacity-0"}`}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline gap-x-1.5 text-sm">
                    <span className="font-semibold">{suggestion.name}</span>
                    {suggestion.strength ? <span>{suggestion.strength}</span> : null}
                    {suggestion.dosage_form ? (
                      <span className="text-xs text-muted-foreground">
                        {suggestion.dosage_form}
                      </span>
                    ) : null}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {[suggestion.generic_name, suggestion.manufacturer]
                      .filter(Boolean)
                      .join(" · ") || "Saved medicine"}
                  </span>
                </span>
                <span className="shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] text-muted-foreground">
                  {suggestion.origin === "catalog" ? suggestion.source_name || "Catalog" : "Recent"}
                </span>
              </button>
            ))
          ) : (
            <div className="px-3 py-2 text-xs text-muted-foreground">
              No match yet. Keep typing to enter this medicine manually.
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
