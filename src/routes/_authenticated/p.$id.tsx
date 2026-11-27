import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { printInAndroidApp, savePrescriptionPdf } from "@/lib/rx-pdf";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { supabase } from "@/integrations/supabase/client";
import { PrescriptionPad } from "@/components/PrescriptionPad";
import type { DoctorProfile, Prescription } from "@/lib/rx-types";
import { Printer, FileDown, ArrowLeft, Trash2, FilePlus2, Copy, Pencil } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/p/$id")({
  validateSearch: (search: Record<string, unknown>): { autoPrint?: boolean } =>
    search.autoPrint === true || search.autoPrint === "1" || search.autoPrint === 1
      ? { autoPrint: true }
      : {},
  component: ViewRx,
});

function ViewRx() {
  const { id } = Route.useParams();
  const { autoPrint } = Route.useSearch();
  const navigate = useNavigate();
  const [doctor, setDoctor] = useState<DoctorProfile | null>(null);
  const [rx, setRx] = useState<Prescription | null>(null);
  const [mounted, setMounted] = useState(false);
  const autoPrintStarted = useRef(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    (async () => {
      const [{ data: doc }, { data: rxData }] = await Promise.all([
        supabase.from("doctor_profiles").select("*").maybeSingle(),
        supabase.from("prescriptions").select("*").eq("id", id).maybeSingle(),
      ]);
      if (rxData) {
        const prescription = rxData as unknown as Prescription;
        setRx(prescription);
        setDoctor(
          (prescription.branding_snapshot as DoctorProfile | null | undefined) ??
            (doc as DoctorProfile | null),
        );
      } else if (doc) {
        setDoctor(doc as DoctorProfile);
      }
    })();
  }, [id]);

  const remove = async () => {
    if (!confirm("Delete this prescription?")) return;
    // Soft delete: a tombstone reaches every signed-in device (docs/SYNC.md).
    // If the database has not been migrated yet, fall back to a hard delete.
    let { error } = await supabase
      .from("prescriptions")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", id);
    if (error && /deleted_at/i.test(error.message)) {
      ({ error } = await supabase.from("prescriptions").delete().eq("id", id));
    }
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Deleted");
    navigate({ to: "/" });
  };

  const [pdfBusy, setPdfBusy] = useState(false);
  const savePdf = async () => {
    setPdfBusy(true);
    try {
      const where = await savePrescriptionPdf(`Rx-${rx?.patient_name ?? "prescription"}`);
      if (where !== "Cancelled") toast.success(`PDF ready: ${where}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not make PDF");
    } finally {
      setPdfBusy(false);
    }
  };

  const handlePrint = useCallback(() => {
    // Inside the Rx Pad Android app the browser print call does nothing — use the app's own print path.
    const insideApp = window as unknown as { RxNative?: unknown; Capacitor?: unknown };
    if (insideApp.RxNative || insideApp.Capacitor) {
      if (autoPrint)
        navigate({ to: "/p/$id", params: { id }, search: { autoPrint: false }, replace: true });
      void printInAndroidApp(`Rx-${rx?.patient_name ?? "prescription"}`).catch((e: unknown) =>
        toast.error(e instanceof Error ? e.message : "Could not print"),
      );
      return;
    }
    document.body.classList.add("printing-rx");
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      document.body.classList.remove("printing-rx");
      window.removeEventListener("afterprint", cleanup);
      if (autoPrint) {
        navigate({ to: "/p/$id", params: { id }, search: { autoPrint: false }, replace: true });
      }
    };
    window.addEventListener("afterprint", cleanup);
    window.setTimeout(() => {
      window.print();
      window.setTimeout(cleanup, 0);
    }, 50);
  }, [autoPrint, id, navigate, rx?.patient_name]);

  useEffect(() => {
    if (!autoPrint || !mounted || !doctor || !rx || autoPrintStarted.current) return;
    autoPrintStarted.current = true;
    let cancelled = false;

    const printWhenReady = async () => {
      if (document.fonts?.ready) await document.fonts.ready;
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
      if (!cancelled) handlePrint();
    };
    void printWhenReady();
    return () => {
      cancelled = true;
    };
  }, [autoPrint, doctor, handlePrint, mounted, rx]);

  const pad =
    doctor && rx ? (
      <PrescriptionPad doctor={doctor} rx={{ ...rx, medicines: rx.medicines ?? [] }} />
    ) : null;

  return (
    <div className="mx-auto max-w-[1100px] px-4 py-6 rx-screen-only">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 no-print">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back to patients
        </Link>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => navigate({ to: "/new", search: { edit: id, copyMeds: false } })}
            className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm hover:bg-accent"
          >
            <Pencil className="h-4 w-4" /> Edit
          </button>
          <button
            onClick={() => navigate({ to: "/new", search: { from: id, copyMeds: false } })}
            className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm hover:bg-accent"
          >
            <FilePlus2 className="h-4 w-4" /> New Rx for this patient
          </button>
          <button
            onClick={() => navigate({ to: "/new", search: { from: id, copyMeds: true } })}
            className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm hover:bg-accent"
          >
            <Copy className="h-4 w-4" /> Repeat with same meds
          </button>
          <button
            onClick={remove}
            className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm text-destructive hover:bg-destructive/10"
          >
            <Trash2 className="h-4 w-4" /> Delete
          </button>
          <button
            onClick={handlePrint}
            className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Printer className="h-4 w-4" /> Print
          </button>
          <button
            onClick={savePdf}
            disabled={pdfBusy || !pad}
            className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            <FileDown className="h-4 w-4" /> {pdfBusy ? "Making PDF…" : "Save as PDF"}
          </button>
        </div>
      </div>
      <p className="no-print mb-3 text-xs text-muted-foreground">
        For best results choose Margins: None and turn off Headers and footers in the print dialog.
      </p>
      <div className="overflow-auto">
        <div className="mx-auto" style={{ width: "210mm" }}>
          {pad ?? (
            <div className="rx-pad shadow-lg flex items-center justify-center text-muted-foreground">
              Loading…
            </div>
          )}
        </div>
      </div>
      {mounted && pad
        ? createPortal(<div className="rx-print-portal">{pad}</div>, document.body)
        : null}
    </div>
  );
}
