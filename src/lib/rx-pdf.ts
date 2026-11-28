// Makes a real A4 PDF of the prescription in the page itself (no print dialog needed), and delivers it:
// inside the Rx Pad Android app → saved to Downloads/RxPad and opened/shared natively;
// in a normal browser → share sheet on phones, download on computers.
import { buildPrintHtml } from "@/lib/print-rx";

type NativeBridge = {
  printHtml?: (html: string, name: string) => void | Promise<boolean>;
  /** Windows: WebView2 lays the PDF out itself; the app never screenshots the page. */
  savePdfNative?: (name: string) => Promise<string>;
  savePdfAsNative?: (name: string) => Promise<string>;
  nativePrint?: boolean;
  savePdfBase64Async?: (reqId: string, name: string, base64: string, mode: string) => void;
  savePdfBase64?: (name: string, base64: string, mode: string) => string;
  saveFile?: (name: string, text: string) => string;
};

const bridge = (): NativeBridge | undefined =>
  typeof window === "undefined"
    ? undefined
    : (window as unknown as { RxNative?: NativeBridge }).RxNative;

/** True when running inside the Rx Pad Android app (any version). */
export function insideAndroidApp(): boolean {
  if (typeof window === "undefined") return false;
  return !!bridge() || !!(window as unknown as { Capacitor?: unknown }).Capacitor;
}

export class AppTooOldError extends Error {
  constructor() {
    super("Please update the Rx Pad app to the latest version to save or print PDFs.");
  }
}

const safeName = (n: string) => {
  const base = n
    .replace(/[/\\]/g, "")
    .replace(/\.pdf$/i, "")
    .replace(/[^\w\- .]+/g, "_")
    .replace(/^[._\s]+/, "")
    .trim()
    .slice(0, 80)
    .trim();
  return (base || "Prescription") + ".pdf";
};

type RxWindow = Window & {
  __rxOnPdfSaved?: (reqId: string, ok: boolean, result: string) => void;
  __rxOnPrintEvent?: (ok: boolean, message: string) => void;
  __rxPrintStarted?: boolean;
  __rxPrintFailed?: boolean | string;
};
const pendingPdf = new Map<
  string,
  {
    resolve: (result: string) => void;
    reject: (error: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  }
>();
let pdfRequest = 0;
function saveNativePdf(
  b: NativeBridge,
  filename: string,
  base64: string,
  mode: string,
): Promise<string> {
  if (!b.savePdfBase64Async) {
    const result = b.savePdfBase64!(filename, base64, mode);
    return result.startsWith("Could not")
      ? Promise.reject(new Error(result))
      : Promise.resolve(result);
  }
  const w = window as RxWindow;
  w.__rxOnPdfSaved = (id, ok, result) => {
    const pending = pendingPdf.get(id);
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingPdf.delete(id);
    if (ok) pending.resolve(result);
    else pending.reject(new Error(result || "Could not save PDF"));
  };
  return new Promise((resolve, reject) => {
    const id = `${Date.now()}-${++pdfRequest}`;
    const timer = setTimeout(() => {
      pendingPdf.delete(id);
      reject(new Error("Saving PDF timed out. Check Downloads before trying again."));
    }, 30_000);
    pendingPdf.set(id, { resolve, reject, timer });
    try {
      b.savePdfBase64Async!(id, filename, base64, mode);
    } catch (error) {
      clearTimeout(timer);
      pendingPdf.delete(id);
      reject(error);
    }
  });
}

/** Renders the prescription (from .rx-print-portal) into an A4 PDF blob. */
export async function makePrescriptionPdf(): Promise<Blob> {
  const portal = document.querySelector(".rx-print-portal");
  const pad = portal?.querySelector(".rx-pad") ?? document.querySelector(".rx-pad");
  if (!pad) throw new Error("Prescription is still loading — try again in a moment.");
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import("html2canvas-pro"),
    import("jspdf"),
  ]);

  // Off-screen copy at exact A4 width so phone screen size doesn't affect the layout.
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = "position:fixed;left:-10000px;top:0;width:210mm;background:#fff;z-index:-1;";
  const clone = pad.cloneNode(true) as HTMLElement;
  clone.classList.add("rx-pad--export");
  host.appendChild(clone);
  document.body.appendChild(host);
  try {
    if (document.fonts?.ready) await document.fonts.ready;
    await Promise.all(
      Array.from(clone.querySelectorAll("img")).map((img) =>
        img.complete ? Promise.resolve() : img.decode().catch(() => undefined),
      ),
    );
    const canvas = await html2canvas(clone, {
      scale: 2,
      useCORS: true,
      backgroundColor: "#ffffff",
      logging: false,
    });
    const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
    const pageW = 210,
      pageH = 297;
    const imgH = (canvas.height * pageW) / canvas.width;
    const img = canvas.toDataURL("image/jpeg", 0.92);
    // A few px of rounding shouldn't create an empty second page.
    if (imgH <= pageH + 2) {
      pdf.addImage(img, "JPEG", 0, 0, pageW, Math.min(imgH, pageH));
    } else {
      let y = 0;
      while (y < imgH - 2) {
        if (y > 0) pdf.addPage();
        pdf.addImage(img, "JPEG", 0, -y, pageW, imgH);
        y += pageH;
      }
    }
    return pdf.output("blob");
  } finally {
    host.remove();
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/**
 * Makes the PDF and hands it to the user. mode "share" opens the share menu, "open" opens it in a PDF viewer.
 * Returns a short description of where it went.
 */
export async function savePrescriptionPdf(
  name: string,
  mode: "share" | "open" = "share",
): Promise<string> {
  const b = bridge();
  const filename = safeName(name);
  // Windows: no screenshot round-trip. WebView2 lays the page out for paper, so the
  // file is real text in an A4 page. "open" asks where to save; "share" saves to
  // Documents and opens the viewer.
  if (b?.savePdfNative || b?.savePdfAsNative) {
    if (mode === "open" && b.savePdfAsNative) return b.savePdfAsNative(filename);
    const save = b.savePdfNative ?? b.savePdfAsNative;
    return save!(filename);
  }
  if (insideAndroidApp() && !b?.savePdfBase64 && !b?.savePdfBase64Async) throw new AppTooOldError();
  const blob = await makePrescriptionPdf();
  if (b?.savePdfBase64Async || b?.savePdfBase64) {
    return saveNativePdf(b, filename, await blobToBase64(blob), mode);
  }
  const file = new File([blob], filename, { type: "application/pdf" });
  const touch = matchMedia("(pointer: coarse)").matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return "Shared";
    } catch (e) {
      if ((e as DOMException).name === "AbortError") return "Cancelled";
    }
  }
  downloadBlob(blob, filename);
  return `Downloaded ${filename}`;
}

/** Native print confirmation, with legacy flags and a bounded fallback wait. */
export async function printInAndroidApp(name: string): Promise<boolean> {
  if (!insideAndroidApp()) return false;
  const b = bridge();
  if (!b?.printHtml) return false;
  const w = window as RxWindow;
  const html = buildPrintHtml(name);
  // Windows: the system print dialog is opened by the shell; there is no
  // "print started" event to wait for.
  if (b.nativePrint) {
    try {
      const ok = await Promise.resolve(b.printHtml(html ?? "", name));
      if (ok === false) return false;
      return true;
    } catch {
      return false;
    }
  }
  if (html) {
    const started = await new Promise<boolean>((resolve) => {
      const previous = w.__rxOnPrintEvent;
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        clearInterval(poll);
        if (w.__rxOnPrintEvent === onEvent) w.__rxOnPrintEvent = previous;
        resolve(ok);
      };
      const onEvent = (ok: boolean, _message: string) => finish(ok);
      w.__rxPrintStarted = false;
      w.__rxPrintFailed = false;
      w.__rxOnPrintEvent = onEvent;
      const poll = setInterval(() => {
        if (w.__rxPrintStarted) finish(true);
        else if (w.__rxPrintFailed) finish(false);
      }, 50);
      const timeout = setTimeout(() => finish(!!w.__rxPrintStarted), 4500);
      try {
        b.printHtml!(html, name);
      } catch {
        finish(false);
      }
    });
    if (started || (!b.savePdfBase64 && !b.savePdfBase64Async)) return true;
  }
  await savePrescriptionPdf(name, "open");
  return true;
}
