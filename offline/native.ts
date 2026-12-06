import { printInAndroidApp } from "@/lib/rx-pdf";
import { onlineBaseUrl, onlineSignInUrl } from "./online-url";
// Bridges to the small native helpers in the Android shell (android-shell/ MainActivity).
type AndroidBridge = {
  printHtml?: (html: string, name: string) => void | Promise<boolean>;
  saveFile?: (name: string, text: string) => string;
  saveFileAsync?: (name: string, text: string) => Promise<string>;
  deviceSeed?: () => string;
  openExternal?: (url: string) => void;
  /** Desktop shells carry these; Android does not. */
  nativePrint?: boolean;
  setTitle?: (title: string) => void;
  savePdfNative?: (name: string) => Promise<string>;
  savePdfAsNative?: (name: string) => Promise<string>;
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

export async function saveTextFile(name: string, text: string): Promise<string> {
  const b = bridge();
  // The Windows shell can only answer asynchronously; a failed write has to reach the
  // toast instead of a path that was never written.
  if (b?.saveFileAsync) {
    try {
      return await b.saveFileAsync(name, text);
    } catch (err) {
      return `Could not save ${name}: ${err instanceof Error ? err.message : String(err)}`;
    }
  }
  if (b?.saveFile) return b.saveFile(name, text);
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return `Downloads/${name}`;
}

/** Desktop window title follows the clinic name; Android ignores it. */
export function setWindowTitle(title: string): void {
  try {
    bridge()?.setTitle?.(title);
  } catch {
    // A title that cannot be set is not worth interrupting the clinic for.
  }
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
export const ONLINE_URL = onlineBaseUrl(import.meta.env.VITE_ONLINE_URL);
export const ONLINE_SIGN_IN_URL = onlineSignInUrl(ONLINE_URL);

type AndroidSiteBridge = AndroidBridge & { showSite?: (url: string) => void };

// Opens the owner website inside the app: a full-screen native dialog WebView
// on Android (added in MainActivity.showSite), a new tab in a plain browser.
// Sign-in and data pull happen in the app itself; this viewer is only for
// browsing the admin site without leaving Rx Pad.
export function openSite(url: string): void {
  const b = bridge() as AndroidSiteBridge | undefined;
  if (b?.showSite) {
    b.showSite(url);
    return;
  }
  window.open(url, "_blank", "noopener");
}
