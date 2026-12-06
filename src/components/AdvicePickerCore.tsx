import { useMemo, useState } from "react";
import { BookOpenText, Check, Plus, Search, ShieldAlert, X } from "lucide-react";
import { ADVICE_TEMPLATES, type AdviceTemplate } from "@/lib/advice-templates";

export function AdvicePickerCore({
  value,
  onChange,
  extraTemplates = [],
  onOpenChange,
}: {
  value: string;
  onChange: (value: string) => void;
  extraTemplates?: AdviceTemplate[];
  onOpenChange?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("সব");

  const templates = useMemo(() => {
    const seen = new Set<string>();
    return [...extraTemplates, ...ADVICE_TEMPLATES].filter((template) => {
      const key = template.text.trim();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [extraTemplates]);

  const categories = useMemo(
    () => ["সব", ...new Set(templates.map((template) => template.category))],
    [templates],
  );

  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return templates.filter((template) => {
      if (category !== "সব" && template.category !== category) return false;
      return !term || `${template.text} ${template.category}`.toLocaleLowerCase().includes(term);
    });
  }, [category, query, templates]);

  const add = (text: string) => {
    if (value.includes(text)) return;
    const current = value.trimEnd();
    onChange(`${current}${current ? "\n" : ""}• ${text}`);
  };

  return (
    <div className="mt-2 rounded-md border bg-muted/25">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          onOpenChange?.(next);
        }}
        className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left"
        aria-expanded={open}
      >
        <span className="inline-flex items-center gap-2 text-xs font-medium">
          <BookOpenText className="h-4 w-4 text-primary" /> Bangla advice library
          <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] text-primary">
            {templates.length}
          </span>
        </span>
        <span className="text-[11px] text-muted-foreground">{open ? "Close" : "Search & add"}</span>
      </button>

      {open ? (
        <div className="border-t p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              aria-label="Search Bangla advice"
              onChange={(event) => setQuery(event.target.value)}
              className="w-full rounded-md border bg-background py-1.5 pl-8 pr-8 text-sm font-bn focus:outline-none focus:ring-2 focus:ring-ring"
              placeholder="বাংলায় পরামর্শ খুঁজুন…"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          <div className="mt-2 flex gap-1 overflow-x-auto pb-1">
            {categories.map((item) => (
              <button
                type="button"
                key={item}
                onClick={() => setCategory(item)}
                className={`shrink-0 rounded-full border px-2 py-1 text-[11px] font-bn ${category === item ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-accent"}`}
              >
                {item}
              </button>
            ))}
          </div>

          <div className="mt-2 max-h-72 overflow-auto rounded-md border bg-background">
            {filtered.length ? (
              filtered.map((template) => {
                const selected = value.includes(template.text);
                return (
                  <button
                    type="button"
                    key={template.id}
                    onClick={() => add(template.text)}
                    disabled={selected}
                    className="flex w-full items-start gap-2 border-b px-3 py-2 text-left last:border-0 hover:bg-accent disabled:bg-emerald-50 disabled:opacity-80"
                  >
                    {selected ? (
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <Plus className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    )}
                    <span className="min-w-0 flex-1 font-bn text-xs leading-relaxed">
                      {template.text}
                    </span>
                    {template.contextSensitive ? (
                      <span className="shrink-0 rounded-full border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[9px] text-amber-800">
                        প্রাসঙ্গিক হলে
                      </span>
                    ) : null}
                  </button>
                );
              })
            ) : (
              <div className="px-3 py-5 text-center text-xs text-muted-foreground">
                কোনো মিল পাওয়া যায়নি।
              </div>
            )}
          </div>

          <div className="mt-2 flex items-start gap-1.5 text-[10px] leading-relaxed text-muted-foreground">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
            <span>
              Templates are never added automatically. The prescriber must confirm that every
              selected instruction is appropriate for this patient.
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
