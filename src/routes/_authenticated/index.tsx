import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Prescription } from "@/lib/rx-types";
import {
  FilePlus2,
  Search,
  FileText,
  Users,
  ListOrdered,
  ChevronRight,
  Pencil,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/")({
  component: Dashboard,
});

type Tab = "prescriptions" | "patients";

function Dashboard() {
  const navigate = useNavigate();
  const [items, setItems] = useState<Prescription[] | null>(null);
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<Tab>("prescriptions");

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("prescriptions")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(500);
      setItems((data as unknown as Prescription[]) ?? []);
    })();
  }, []);

  const filteredRx = (items ?? []).filter((p) => {
    if (!q.trim()) return true;
    const s = q.toLowerCase();
    return (
      p.patient_name?.toLowerCase().includes(s) ||
      p.mobile?.toLowerCase().includes(s) ||
      p.cc?.toLowerCase().includes(s)
    );
  });

  const patients = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        patient_name: string;
        age: string | null;
        sex: string | null;
        mobile: string | null;
        last_visit: string;
        visit_count: number;
        last_id: string;
      }
    >();
    for (const p of items ?? []) {
      const key = p.mobile?.trim() || p.patient_name.trim().toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.visit_count += 1;
        if (p.visit_date > existing.last_visit) {
          existing.last_visit = p.visit_date;
          existing.last_id = p.id;
          existing.patient_name = p.patient_name;
          existing.age = p.age;
          existing.sex = p.sex;
          existing.mobile = p.mobile;
        }
      } else {
        map.set(key, {
          key,
          patient_name: p.patient_name,
          age: p.age,
          sex: p.sex,
          mobile: p.mobile,
          last_visit: p.visit_date,
          visit_count: 1,
          last_id: p.id,
        });
      }
    }
    const list = Array.from(map.values()).sort((a, b) => (a.last_visit < b.last_visit ? 1 : -1));
    if (!q.trim()) return list;
    const s = q.toLowerCase();
    return list.filter(
      (p) => p.patient_name.toLowerCase().includes(s) || (p.mobile ?? "").toLowerCase().includes(s),
    );
  }, [items, q]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Patients you've seen and prescriptions you've written.
          </p>
        </div>
        <Link
          to="/new"
          className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          <FilePlus2 className="h-4 w-4" /> New prescription
        </Link>
      </div>

      <div className="mb-4 flex items-center gap-1 rounded-md border bg-card p-1 w-fit">
        <TabBtn
          active={tab === "prescriptions"}
          onClick={() => setTab("prescriptions")}
          icon={<ListOrdered className="h-3.5 w-3.5" />}
        >
          Prescriptions
        </TabBtn>
        <TabBtn
          active={tab === "patients"}
          onClick={() => setTab("patients")}
          icon={<Users className="h-3.5 w-3.5" />}
        >
          Patients {items ? `(${patients.length})` : ""}
        </TabBtn>
      </div>

      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={
            tab === "patients"
              ? "Search patients by name or mobile…"
              : "Search by patient name, mobile, or complaint…"
          }
          className="w-full rounded-md border bg-card pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
        />
      </div>

      {items === null ? (
        <div className="py-10 text-center text-sm text-muted-foreground">Loading…</div>
      ) : tab === "prescriptions" ? (
        filteredRx.length === 0 ? (
          <Empty />
        ) : (
          <div className="overflow-hidden rounded-lg border bg-card">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-2">Patient</th>
                  <th className="px-4 py-2 hidden sm:table-cell">Age/Sex</th>
                  <th className="px-4 py-2 hidden md:table-cell">Mobile</th>
                  <th className="px-4 py-2">Date</th>
                  <th className="px-4 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {filteredRx.map((p) => (
                  <tr key={p.id} className="border-t hover:bg-accent/40">
                    <td className="px-4 py-2 font-medium">{p.patient_name}</td>
                    <td className="px-4 py-2 hidden sm:table-cell text-muted-foreground">
                      {[p.age, p.sex].filter(Boolean).join(" / ")}
                    </td>
                    <td className="px-4 py-2 hidden md:table-cell text-muted-foreground">
                      {p.mobile}
                    </td>
                    <td className="px-4 py-2 text-muted-foreground">
                      {new Date(p.visit_date).toLocaleDateString("en-GB")}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <div className="inline-flex items-center gap-3">
                        <Link
                          to="/new"
                          search={{ edit: p.id, copyMeds: false }}
                          className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                          title="Edit"
                        >
                          <Pencil className="h-3.5 w-3.5" /> Edit
                        </Link>
                        <Link
                          to="/p/$id"
                          params={{ id: p.id }}
                          className="text-primary hover:underline"
                        >
                          Open
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : patients.length === 0 ? (
        <Empty />
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-2">Patient</th>
                <th className="px-4 py-2 hidden sm:table-cell">Age/Sex</th>
                <th className="px-4 py-2 hidden md:table-cell">Mobile</th>
                <th className="px-4 py-2">Visits</th>
                <th className="px-4 py-2">Last visit</th>
                <th className="px-4 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {patients.map((p) => (
                <tr key={p.key} className="border-t hover:bg-accent/40">
                  <td className="px-4 py-2 font-medium">{p.patient_name}</td>
                  <td className="px-4 py-2 hidden sm:table-cell text-muted-foreground">
                    {[p.age, p.sex].filter(Boolean).join(" / ")}
                  </td>
                  <td className="px-4 py-2 hidden md:table-cell text-muted-foreground">
                    {p.mobile}
                  </td>
                  <td className="px-4 py-2 text-muted-foreground">{p.visit_count}</td>
                  <td className="px-4 py-2 text-muted-foreground">
                    {new Date(p.last_visit).toLocaleDateString("en-GB")}
                  </td>
                  <td className="px-4 py-2 text-right">
                    <button
                      onClick={() =>
                        navigate({ to: "/new", search: { from: p.last_id, copyMeds: false } })
                      }
                      className="inline-flex items-center gap-1 text-primary hover:underline"
                    >
                      New Rx <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function TabBtn({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-sm transition ${active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"}`}
    >
      {icon}
      {children}
    </button>
  );
}

function Empty() {
  return (
    <div className="rounded-lg border bg-card p-10 text-center">
      <FileText className="mx-auto h-8 w-8 text-muted-foreground" />
      <p className="mt-3 text-sm text-muted-foreground">No prescriptions yet.</p>
      <Link
        to="/new"
        className="mt-4 inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
      >
        <FilePlus2 className="h-4 w-4" /> Write the first one
      </Link>
    </div>
  );
}
