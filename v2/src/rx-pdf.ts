// A4 PDF of the prescription pad, generated in the page (html2canvas-pro + jsPDF).
// Inside the Rx Pad Android shell the PDF is handed to RxNative.savePdfBase64
// (saved to Downloads/RxPad); in a browser it is shared or downloaded.

type NativeBridge = {
  savePdfBase64Async?: (reqId: string, name: string, base64: string, mode: string) => void;
  savePdfBase64?: (name: string, base64: string, mode: string) => string;
};

const bridge = (): NativeBridge | undefined =>
  typeof window === "undefined"
    ? undefined
    : (window as unknown as { RxNative?: NativeBridge }).RxNative;

export function insideAndroidApp(): boolean {
  if (typeof window === "undefined") return false;
  return !!bridge() || !!(window as unknown as { Capacitor?: unknown }).Capacitor;
}

const safeName = (n: string) => {
  const base = n
    .replace(/[/\\]/g, "")
    .replace(/\.pdf$/i, "")
    .replace(/[^\w\- .]+/g, "_")
    .trim()
    .slice(0, 80)
    .trim();
  return (base || "Prescription") + ".pdf";
};

type PdfWindow = Window & {
  __rxOnPdfSaved?: (reqId: string, ok: boolean, result: string) => void;
};

const pendingPdf = new Map<
  string,
  { resolve: (r: string) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }
>();
let pdfRequest = 0;

function saveNativePdf(b: NativeBridge, filename: string, base64: string, mode: string): Promise<string> {
  if (!b.savePdfBase64Async) {
    const result = b.savePdfBase64!(filename, base64, mode);
    return result.startsWith("Could not")
      ? Promise.reject(new Error(result))
      : Promise.resolve(result);
  }
  const w = window as PdfWindow;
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
      reject(new Error("pdf-timeout"));
    }, 30_000);
    pendingPdf.set(id, { resolve, reject, timer });
    try {
      b.savePdfBase64Async!(id, filename, base64, mode);
    } catch (error) {
      clearTimeout(timer);
      pendingPdf.delete(id);
      reject(error as Error);
    }
  });
}

/** Renders the .pad element into an A4 PDF blob. */
export async function makePrescriptionPdf(): Promise<Blob> {
  const pad = document.querySelector(".pad");
  if (!pad) throw new Error("no-pad");
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import("html2canvas-pro"),
    import("jspdf"),
  ]);

  // Off-screen copy at exact A4 width so the phone screen size never affects layout.
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = "position:fixed;left:-10000px;top:0;width:210mm;background:#fff;z-index:-1;";
  const clone = pad.cloneNode(true) as HTMLElement;
  clone.classList.add("pad--export");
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
    const pageW = 210;
    const pageH = 297;
    const imgH = (canvas.height * pageW) / canvas.width;
    const img = canvas.toDataURL("image/jpeg", 0.92);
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
 * Makes the PDF and hands it to the user. mode "share" opens the share menu,
 * "open" opens it in a viewer. Returns a short description of where it went.
 */
export async function savePrescriptionPdf(
  name: string,
  mode: "share" | "open" = "share",
): Promise<string> {
  const b = bridge();
  const blob = await makePrescriptionPdf();
  const filename = safeName(name);
  if (b?.savePdfBase64Async || b?.savePdfBase64) {
    return saveNativePdf(b, filename, await blobToBase64(blob), mode);
  }
  const file = new File([blob], filename, { type: "application/pdf" });
  const touch = matchMedia("(pointer: coarse)").matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return "shared";
    } catch (e) {
      if ((e as DOMException).name === "AbortError") return "cancelled";
    }
  }
  downloadBlob(blob, filename);
  return filename;
}
