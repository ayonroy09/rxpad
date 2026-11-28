/**
 * In-app replacement for window.confirm. The Android WebView (Capacitor) and the
 * Windows Tauri WebView2 never show JS confirm dialogs — window.confirm returns
 * false immediately, which silently disabled every guarded button (new
 * prescription with unsaved changes, delete, backup restore, license removal).
 * Screens call askConfirm(); the App component registers a handler that shows
 * a real in-app dialog. Falls back to window.confirm in plain browsers.
 */
type ConfirmHandler = (message: string) => Promise<boolean>;

let handler: ConfirmHandler | null = null;

export function registerConfirmHandler(next: ConfirmHandler | null) {
  handler = next;
}

export function askConfirm(message: string): Promise<boolean> {
  if (handler) return handler(message);
  if (typeof window === "undefined") return Promise.resolve(true);
  return Promise.resolve(window.confirm(message));
}
