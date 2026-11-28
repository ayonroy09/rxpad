//! The Windows menu bar. A real Win32 menu (File / Edit / View / Help) with
//! keyboard accelerators is what separates an installed Windows program from a
//! page in a browser tab; every action it offers is one the app already performs.

use tauri::menu::{Menu, MenuBuilder, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder};
use tauri::{AppHandle, Manager, Runtime};

pub fn main_menu<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    let new_rx = MenuItemBuilder::with_id("new-rx", "New prescription")
        .accelerator("Ctrl+N")
        .build(app)?;
    let save_pdf = MenuItemBuilder::with_id("save-pdf", "Save prescription as PDF…")
        .accelerator("Ctrl+S")
        .build(app)?;
    let save_pdf_as = MenuItemBuilder::with_id("save-pdf-as", "Save PDF as…")
        .accelerator("Ctrl+Shift+S")
        .build(app)?;
    let print = MenuItemBuilder::with_id("print-rx", "Print…")
        .accelerator("Ctrl+P")
        .build(app)?;
    let exit = PredefinedMenuItem::quit(app, Some("Exit"))?;

    let file = SubmenuBuilder::new(app, "File")
        .item(&new_rx)
        .separator()
        .item(&save_pdf)
        .item(&save_pdf_as)
        .item(&print)
        .separator()
        .item(&exit)
        .build()?;

    let cut = PredefinedMenuItem::cut(app, Some("Cut"))?;
    let copy = PredefinedMenuItem::copy(app, Some("Copy"))?;
    let paste = PredefinedMenuItem::paste(app, Some("Paste"))?;
    let select_all = PredefinedMenuItem::select_all(app, Some("Select all"))?;
    let edit = SubmenuBuilder::new(app, "Edit")
        .item(&cut)
        .item(&copy)
        .item(&paste)
        .item(&select_all)
        .build()?;

    let patients = MenuItemBuilder::with_id("patients", "Patients")
        .accelerator("Ctrl+1")
        .build(app)?;
    let settings = MenuItemBuilder::with_id("settings", "Clinic profile and settings")
        .accelerator("Ctrl+2")
        .build(app)?;
    let admin = MenuItemBuilder::with_id("admin", "Clinic admin")
        .accelerator("Ctrl+M")
        .build(app)?;
    let reload = MenuItemBuilder::with_id("reload", "Reload")
        .accelerator("F5")
        .build(app)?;
    let view = SubmenuBuilder::new(app, "View")
        .item(&patients)
        .item(&settings)
        .item(&admin)
        .separator()
        .item(&reload)
        .build()?;

    let data_folder = MenuItemBuilder::with_id("data-folder", "Open data folder").build(app)?;
    let about = MenuItemBuilder::with_id("about", "About Rx Pad").build(app)?;
    let help = SubmenuBuilder::new(app, "Help")
        .item(&data_folder)
        .item(&about)
        .build()?;

    MenuBuilder::new(app)
        .item(&file)
        .item(&edit)
        .item(&view)
        .item(&help)
        .build()
}

/// The owner-site window's own menu: it has no address bar, so Back, Forward and
/// Close have to live somewhere. Alt+Left is the shortcut Windows users expect.
#[cfg(windows)]
pub fn site_menu<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    let back = MenuItemBuilder::with_id("site-back", "Back")
        .accelerator("Alt+Left")
        .build(app)?;
    let forward = MenuItemBuilder::with_id("site-forward", "Forward")
        .accelerator("Alt+Right")
        .build(app)?;
    let reload = MenuItemBuilder::with_id("site-reload", "Reload")
        .accelerator("F5")
        .build(app)?;
    let close = MenuItemBuilder::with_id("site-close", "Close")
        .accelerator("Ctrl+W")
        .build(app)?;

    let navigation = SubmenuBuilder::new(app, "Navigation")
        .item(&back)
        .item(&forward)
        .item(&reload)
        .build()?;
    let window = SubmenuBuilder::new(app, "Window").item(&close).build()?;

    MenuBuilder::new(app)
        .item(&navigation)
        .item(&window)
        .build()
}

/// Where the site window's own actions are handled (they run JS in that window).
#[cfg(windows)]
pub fn handle_site_menu(app: &AppHandle, id: &str) {
    let Some(window) = app.get_webview_window("site") else {
        return;
    };
    match id {
        "site-back" => {
            let _ = window.eval("history.back()");
        }
        "site-forward" => {
            let _ = window.eval("history.forward()");
        }
        "site-reload" => {
            let _ = window.eval("location.reload()");
        }
        "site-close" => {
            let _ = window.close();
        }
        _ => {}
    }
}
