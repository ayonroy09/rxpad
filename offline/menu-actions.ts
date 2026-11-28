/** The actions the Windows menu bar can ask for, keyed by the id the Rust menu
 *  sends (`windows-shell/src-tauri/src/menu.rs`). One table, so a menu item and
 *  the code that answers it cannot drift apart — a mismatch shows up as a dead
 *  menu item and a misleading toast.
 */
export type MenuIntent =
  | { kind: "nav"; view: "edit" | "list" | "settings" | "admin" }
  | { kind: "reload" }
  | { kind: "prescription"; action: "print" | "save-pdf" | "save-pdf-as" };

export const MENU_ACTIONS: Record<string, MenuIntent> = {
  new: { kind: "nav", view: "edit" },
  patients: { kind: "nav", view: "list" },
  settings: { kind: "nav", view: "settings" },
  admin: { kind: "nav", view: "admin" },
  reload: { kind: "reload" },
  print: { kind: "prescription", action: "print" },
  "save-pdf": { kind: "prescription", action: "save-pdf" },
  "save-pdf-as": { kind: "prescription", action: "save-pdf-as" },
  // Shells built before 3.0.3 sent these hyphenated ids; keep them working.
  "new-rx": { kind: "nav", view: "edit" },
  "print-rx": { kind: "prescription", action: "print" },
};
