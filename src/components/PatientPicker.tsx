import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Prescription } from "@/lib/rx-types";
import { Search, X, History } from "lucide-react";

type PatientHit = {
  patient_name: string;
  age: string | null;
  sex: string | null;
  mobile: string | null;
  weight: string | null;
  last_visit: string;
  visit_count: number;
  last_id: string;
  patient_id: string | null;
};

export function PatientPicker({
  onPick,
  onClear,
  hasPatient,
}: {
  onPick: (p: PatientHit) => void;
  onClear: () => void;
  hasPatient: boolean;
}) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<PatientHit[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(async () => {
      const term = q.trim();
      if (!term) {
        setHits([]);
        return;
      }
      setLoading(true);
      const { data } = await supabase
        .from("prescriptions")
        .select("id, patient_name, age, sex, mobile, weight, visit_date, created_at, patient_id")
        .is("deleted_at", null)
        .or(`patient_name.ilike.%${term}%,mobile.ilike.%${term}%`)
        .order("created_at", { ascending: false })
        .limit(50);
      setLoading(false);
      const rows = (data ?? []) as (Pick<
        Prescription,
        "id" | "patient_name" | "age" | "sex" | "mobile" | "weight" | "visit_date" | "created_at"
      > & { patient_id: string | null })[];
      // group by mobile (fallback to lowercased name)
      const map = new Map<string, PatientHit>();
      for (const r of rows) {
        const key = r.mobile?.trim() || r.patient_name.trim().toLowerCase();
        const existing = map.get(key);
        if (existing) {
          existing.visit_count += 1;
          if (!existing.patient_id && r.patient_id) existing.patient_id = r.patient_id;
        } else {
          map.set(key, {
            patient_name: r.patient_name,
            age: r.age,
            sex: r.sex,
            mobile: r.mobile,
            weight: r.weight,
            last_visit: r.visit_date,
            visit_count: 1,
            last_id: r.id,
            patient_id: r.patient_id ?? null,
          });
        }
      }
      setHits(Array.from(map.values()).slice(0, 12));
    }, 200);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            value={q}
            aria-label="Search past patient by name or mobile"
            onChange={(e) => {
              setQ(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            placeholder="Search past patient by name or mobile…"
            className="w-full rounded-md border bg-background pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        {hasPatient && (
          <button
            type="button"
            onClick={() => {
              onClear();
              setQ("");
            }}
            className="inline-flex items-center gap-1.5 rounded-md border bg-background px-3 py-2 text-xs text-muted-foreground hover:bg-accent"
          >
            <X className="h-3.5 w-3.5" /> Clear
          </button>
        )}
      </div>
      {open && q.trim() && (
        <div className="absolute z-20 mt-1 w-full rounded-md border bg-popover shadow-lg max-h-80 overflow-auto">
          {loading ? (
            <div className="px-3 py-3 text-sm text-muted-foreground">Searching…</div>
          ) : hits.length === 0 ? (
            <div className="px-3 py-3 text-sm text-muted-foreground">
              No past patient matches — fill the form below to add a new one.
            </div>
          ) : (
            hits.map((h) => (
              <button
                key={h.last_id}
                type="button"
                onClick={() => {
                  onPick(h);
                  setOpen(false);
                  setQ("");
                }}
                className="flex w-full items-start gap-3 border-b px-3 py-2 text-left text-sm last:border-0 hover:bg-accent"
              >
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate">{h.patient_name}</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {[h.age && `${h.age}y`, h.sex, h.mobile].filter(Boolean).join(" · ")}
                  </div>
                </div>
                <div className="text-xs text-muted-foreground flex items-center gap-1 shrink-0">
                  <History className="h-3 w-3" />
                  {h.visit_count} · {new Date(h.last_visit).toLocaleDateString("en-GB")}
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
