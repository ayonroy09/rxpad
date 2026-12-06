import { useEffect, useRef, useState } from "react";
import { BadgeCheck, Building2, ExternalLink, LoaderCircle, Search, UserRound } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { searchProviders } from "@/lib/catalog.functions";
import type { ProviderDirectoryItem } from "@/lib/rx-types";

type DirectoryType = "doctor" | "clinic";

export function ProviderDirectorySearch({
  onApply,
}: {
  onApply: (profile: ProviderDirectoryItem) => void;
}) {
  const [type, setType] = useState<DirectoryType>("doctor");
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<ProviderDirectoryItem[]>([]);
  const [selected, setSelected] = useState<ProviderDirectoryItem | null>(null);
  const [loading, setLoading] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const lookup = useServerFn(searchProviders);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSelected(null);
    const term = query.trim();
    if (term.length < 2) {
      setHits([]);
      setLoading(false);
      return;
    }

    let current = true;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      const safe = term
        .replace(/[%_,()]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      let data: ProviderDirectoryItem[] = [];
      let failed = false;
      try {
        data = (await lookup({ data: { term: safe, type } })) as ProviderDirectoryItem[];
      } catch (err) {
        console.warn("[directory] search failed", err);
        failed = true;
      }

      if (!current) return;
      setLoading(false);
      setUnavailable(failed);
      setHits(data ?? []);
    }, 220);

    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [query, type, lookup]);

  const changeType = (next: DirectoryType) => {
    setType(next);
    setQuery("");
    setHits([]);
    setSelected(null);
  };

  // Applying closes the picker: the pad now shows the doctor, so the results
  // and the review card would only cover it. Focus returns to the search box.
  const apply = (hit: ProviderDirectoryItem) => {
    onApply(hit);
    setQuery("");
    setHits([]);
    setSelected(null);
    inputRef.current?.focus();
  };

  const closeResults = () => {
    setQuery("");
    setHits([]);
    setSelected(null);
  };

  return (
    <div className="space-y-3">
      <div className="flex rounded-md border bg-muted/40 p-1">
        <TypeButton active={type === "doctor"} onClick={() => changeType("doctor")}>
          <UserRound className="h-4 w-4" /> Doctor
        </TypeButton>
        <TypeButton active={type === "clinic"} onClick={() => changeType("clinic")}>
          <Building2 className="h-4 w-4" /> Clinic / diagnostic center
        </TypeButton>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") closeResults();
          }}
          className="w-full rounded-md border bg-background py-2 pl-9 pr-9 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          placeholder={
            type === "doctor"
              ? "Search name or BMDC number…"
              : "Search clinic or diagnostic center…"
          }
          aria-label={type === "doctor" ? "Search doctor directory" : "Search clinic directory"}
        />
        <span role="status" className="sr-only">
          {loading
            ? "Searching the directory…"
            : query.trim().length >= 2
              ? `${hits.length} result${hits.length === 1 ? "" : "s"}`
              : ""}
        </span>
        {loading ? (
          <LoaderCircle className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
        ) : null}
      </div>

      {query.trim().length >= 2 ? (
        <div className="overflow-hidden rounded-md border">
          {hits.length ? (
            hits.map((hit) => (
              <button
                type="button"
                key={hit.id}
                onClick={() => setSelected(hit)}
                className={`flex w-full items-start gap-3 border-b p-3 text-left last:border-0 hover:bg-accent/60 ${selected?.id === hit.id ? "bg-accent" : "bg-background"}`}
              >
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-card">
                  {hit.logo_url ? (
                    <img src={hit.logo_url} alt="" className="h-full w-full object-contain" />
                  ) : type === "doctor" ? (
                    <UserRound className="h-4 w-4" />
                  ) : (
                    <Building2 className="h-4 w-4" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{hit.display_name_en}</span>
                  {hit.display_name_bn ? (
                    <span className="block font-bn text-sm">{hit.display_name_bn}</span>
                  ) : null}
                  <span className="block truncate text-xs text-muted-foreground">
                    {type === "doctor"
                      ? [hit.bmdc_no && `BMDC ${hit.bmdc_no}`, hit.specialty_en, hit.hospital_en]
                          .filter(Boolean)
                          .join(" · ")
                      : [hit.address_en || hit.address_bn, hit.mobile].filter(Boolean).join(" · ")}
                  </span>
                </span>
                {hit.verified_at ? (
                  <BadgeCheck
                    className="mt-1 h-4 w-4 shrink-0 text-emerald-600"
                    aria-label="Source checked"
                  />
                ) : null}
              </button>
            ))
          ) : (
            <div className="bg-background px-3 py-4 text-sm text-muted-foreground">
              {loading
                ? "Searching…"
                : unavailable
                  ? "Search could not reach the directory — your sign-in may have expired. Sign in again, then retry. Manual settings below still work."
                  : "No directory match. Try a different spelling or enter the profile manually below."}
            </div>
          )}
        </div>
      ) : null}

      {selected ? (
        <div className="rounded-md border border-primary/30 bg-primary/5 p-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-sm font-semibold">Review before applying</div>
              <div className="mt-1 text-sm">{selected.display_name_en}</div>
              {selected.qualifications_en ? (
                <div className="mt-1 text-xs text-muted-foreground whitespace-pre-line">
                  {selected.qualifications_en}
                </div>
              ) : null}
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                <span>Source: {selected.source_name}</span>
                {/^https?:\/\//i.test(selected.source_ref) ? (
                  <a
                    href={selected.source_ref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-primary hover:underline"
                  >
                    Open source <ExternalLink className="h-3 w-3" />
                  </a>
                ) : null}
              </div>
            </div>
            <button
              type="button"
              onClick={() => apply(selected)}
              className="shrink-0 rounded-md bg-primary px-3 py-2 text-xs font-medium text-primary-foreground hover:bg-primary/90"
            >
              Apply to pad
            </button>
          </div>
        </div>
      ) : null}

      <p className="text-[11px] text-muted-foreground">
        Imported information is a starting point. Confirm the doctor’s identity, BMDC number,
        qualifications, clinic permission, and logo before saving.
      </p>
    </div>
  );
}

function TypeButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex flex-1 items-center justify-center gap-2 rounded px-3 py-1.5 text-sm ${active ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
    >
      {children}
    </button>
  );
}
