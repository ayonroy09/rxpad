// Builds a standalone A4 page containing only the prescription, for the Android app's native print bridge.
// Used by both the offline app and the website (when the website is opened inside the Android app).
type PrintBridge = { printHtml?: (html: string, name: string) => void };

export function nativePrintBridge(): PrintBridge | undefined {
  if (typeof window === "undefined") return undefined;
  const b = (window as unknown as { RxNative?: PrintBridge }).RxNative;
  return b?.printHtml ? b : undefined;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** Collects all same-origin CSS so the prescription renders identically in a standalone page. */
function collectCss(): string {
  let out = "";
  for (const sheet of Array.from(document.styleSheets)) {
    // Linked sheets are re-linked by absolute URL so their font/image paths keep resolving.
    if (sheet.href) {
      out += `<link rel="stylesheet" href="${escapeHtmlAttr(sheet.href)}">`;
      continue;
    }
    let css = "";
    try {
      for (const r of Array.from(sheet.cssRules)) css += r.cssText + "\n";
    } catch {
      /* cross-origin sheet */
    }
    out += `<style>${css}</style>`;
  }
  return out;
}

/** Absolute URLs for every image so the standalone print page can load them. */
function absolutize(html: string): string {
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  tpl.content.querySelectorAll("img").forEach((img) => {
    const src = img.getAttribute("src");
    if (src && !src.startsWith("data:")) img.setAttribute("src", new URL(src, location.href).href);
  });
  return tpl.innerHTML;
}

/** Standalone A4 HTML containing only the prescription. */
export function buildPrintHtml(title: string): string | null {
  const portal = document.querySelector(".rx-print-portal");
  if (!portal) return null;
  const esc = escapeHtmlAttr(title);
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc}</title>
${collectCss()}
<style>@page{size:A4;margin:0}html,body{margin:0;padding:0;background:#fff}
.rx-print-portal{display:block!important;position:static!important}</style></head>
<body class="printing-rx">${absolutize(portal.outerHTML)}</body></html>`;
}

/** Prints via the Android app if available. Returns false when running in a normal browser. */
export function tryNativePrint(name: string): boolean {
  const b = nativePrintBridge();
  if (!b?.printHtml) return false;
  const html = buildPrintHtml(name);
  if (!html) return false;
  b.printHtml(html, name);
  return true;
}
