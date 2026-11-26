import { printInAndroidApp } from "@/lib/rx-pdf";
// Bridges to the small native helpers in the Android shell (android-shell/ MainActivity).
type AndroidBridge = {
  printHtml?: (html: string, name: string) => void;
  saveFile?: (name: string, text: string) => string;
  deviceSeed?: () => string;
  openExternal?: (url: string) => void;
};
const bridge = (): AndroidBridge | undefined =>
  (window as unknown as { RxNative?: AndroidBridge }).RxNative;

export async function printPage(name: string) {
  if (await printInAndroidApp(name)) return;
  // Browser: switch to print-only layout just for the print dialog.
  document.body.classList.add("printing-rx");
  const done = () => {
    document.body.classList.remove("printing-rx");
    window.removeEventListener("afterprint", done);
  };
  window.addEventListener("afterprint", done);
  setTimeout(() => {
    window.print();
    setTimeout(done, 1000);
  }, 50);
}

export function saveTextFile(name: string, text: string): string {
  const b = bridge();
  if (b?.saveFile) return b.saveFile(name, text);
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return `Downloads/${name}`;
}

export function hardwareSeed(): string {
  try {
    return bridge()?.deviceSeed?.() ?? "";
  } catch {
    return "";
  }
}

// Optional owner-only web sign-in. Set VITE_ONLINE_URL in the environment when
// building; the offline app works with no network and treats this as secondary.
export const ONLINE_URL = import.meta.env.VITE_ONLINE_URL ?? "";

// The Android WebView cannot open a new window, so window.open() is a silent
// no-op there — the bridge hands the URL to the system browser instead.
export function openUrl(url: string): void {
  const b = bridge();
  if (b?.openExternal) {
    b.openExternal(url);
    return;
  }
  window.open(url, "_blank", "noopener");
}
