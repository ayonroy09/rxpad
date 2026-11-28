//! Rx Pad for Windows — the Tauri shell around the offline app (`windows-shell/web`,
//! assembled from `dist-offline`).
//!
//! The web app talks to this file only through `window.RxNative`, the same bridge the
//! Android shell exposes (`android-shell/.../MainActivity.java`). Keeping the surface
//! identical is what lets one bundle run on both platforms:
//!
//! - `deviceSeed()` is synchronous — the seed is injected into the page before any app
//!   script runs (`initialization_script` below), so licensing works unchanged.
//! - `printHtml()` is implemented in `windows-shell/shell/rx-native.js` with
//!   `window.print()` on the app's own document, so the Bangla webfont and every
//!   stylesheet resolve from the same origin. Printing a separate document would
//!   lose the font (cross-origin `@font-face`).
//! - PDFs and backups are written by the commands below, then opened with the
//!   system default app.

use std::fs;
use std::path::{Path, PathBuf};

use base64::{engine::general_purpose::STANDARD, Engine as _};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_dialog::DialogExt;

mod menu;
mod print;

const APP_DIR: &str = "RxPad";

/// Where this copy of Rx Pad keeps its data. Installed builds use `%APPDATA%\RxPad`;
/// a `portable.txt` next to the exe makes the folder beside the exe self-contained.
#[derive(Clone)]
struct Paths {
    data: PathBuf,
    /// Where PDFs and backups are written.
    docs: PathBuf,
    /// The same place as the user sees it, shown in the app's toasts.
    docs_label: String,
    /// WebView2's own profile folder (IndexedDB, localStorage).
    webview: PathBuf,
}

impl Paths {
    fn resolve() -> Self {
        let exe_dir = std::env::current_exe()
            .ok()
            .and_then(|exe| exe.parent().map(Path::to_path_buf));

        let portable = exe_dir
            .as_ref()
            .map(|dir| dir.join("portable.txt").exists())
            .unwrap_or(false);

        if portable {
            let base = exe_dir.unwrap_or_else(std::env::temp_dir);
            let data = base.join("RxPad-data");
            Self {
                webview: data.join("webview"),
                docs: data.join("Documents"),
                docs_label: "RxPad-data\\Documents".to_string(),
                data,
            }
        } else {
            let data = std::env::var_os("APPDATA")
                .map(PathBuf::from)
                .unwrap_or_else(std::env::temp_dir)
                .join(APP_DIR);
            let docs = std::env::var_os("USERPROFILE")
                .map(|home| PathBuf::from(home).join("Documents").join(APP_DIR))
                .unwrap_or_else(|| data.join("Documents"));
            Self {
                webview: data.join("webview"),
                docs,
                docs_label: "Documents\\RxPad".to_string(),
                data,
            }
        }
    }

    fn ensure_docs(&self) -> Result<(), String> {
        fs::create_dir_all(&self.docs)
            .map_err(|e| format!("Could not create {}: {e}", self.docs.display()))
    }

    /// A stable device identity for license keys. `MachineGuid` survives reinstalls and
    /// app updates; the fallback is a random id kept in the data folder.
    fn seed(&self) -> String {
        if let Some(guid) = machine_guid() {
            return guid;
        }
        let file = self.data.join("device.id");
        if let Ok(text) = fs::read_to_string(&file) {
            let text = text.trim().to_string();
            if text.len() >= 8 {
                return text;
            }
        }
        let seed = random_id();
        let _ = fs::create_dir_all(&self.data);
        let _ = fs::write(&file, &seed);
        seed
    }
}

#[cfg(windows)]
fn machine_guid() -> Option<String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;

    let out = std::process::Command::new("reg")
        .args([
            "query",
            r"HKLM\SOFTWARE\Microsoft\Cryptography",
            "/v",
            "MachineGuid",
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&out.stdout);
    text.split_whitespace()
        .find(|word| word.len() == 36 && word.matches('-').count() == 4)
        .map(|word| word.to_string())
}

#[cfg(not(windows))]
fn machine_guid() -> Option<String> {
    None
}

/// Only used when the registry is unreadable; has to be stable across restarts,
/// so it is persisted by `Paths::seed`.
fn random_id() -> String {
    use std::collections::hash_map::DefaultHasher;
    use std::hash::{Hash, Hasher};
    use std::time::{SystemTime, UNIX_EPOCH};

    let mut hasher = DefaultHasher::new();
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0)
        .hash(&mut hasher);
    std::process::id().hash(&mut hasher);
    std::env::current_exe().ok().hash(&mut hasher);
    format!("{:016x}{:016x}", hasher.finish(), hasher.finish().rotate_left(17))
}

/// Strips anything Windows would reject in a file name, and never lets the page
/// write outside the Rx Pad folder.
fn safe_file_name(name: &str) -> String {
    let base = name
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or("rxpad-file");
    let cleaned: String = base
        .chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
            c if (c as u32) < 32 => '_',
            c => c,
        })
        .collect();
    let trimmed = cleaned.trim().trim_matches('.').trim();
    if trimmed.is_empty() {
        "rxpad-file".to_string()
    } else {
        trimmed.to_string()
    }
}

fn js_string(value: &str) -> String {
    serde_json::to_string(value).unwrap_or_else(|_| "\"\"".to_string())
}

#[tauri::command]
fn device_seed() -> String {
    Paths::resolve().seed()
}

/// Backups (`saveFile` in the app). Returns where it went, like the Android bridge.
#[tauri::command]
fn save_text(name: String, contents: String) -> Result<String, String> {
    let paths = Paths::resolve();
    let file_name = safe_file_name(&name);
    paths.ensure_docs()?;
    fs::write(paths.docs.join(&file_name), contents)
        .map_err(|e| format!("Could not save {file_name}: {e}"))?;
    Ok(format!("{}\\{}", paths.docs_label, file_name))
}

/// Prescription PDFs. `mode` is "open" (open the PDF) or "share" (reveal it in Explorer,
/// since Windows has no share sheet); both hand the file to the OS.
#[tauri::command]
fn save_pdf(name: String, base64: String, mode: String) -> Result<String, String> {
    let paths = Paths::resolve();
    let file_name = safe_file_name(&name);
    let bytes = STANDARD
        .decode(base64.trim())
        .map_err(|e| format!("Could not read the PDF data: {e}"))?;
    paths.ensure_docs()?;
    let file = paths.docs.join(&file_name);
    fs::write(&file, bytes).map_err(|e| format!("Could not save {file_name}: {e}"))?;

    // Windows has no share sheet: both modes hand the PDF to the default viewer.
    let _ = mode;
    let _ = opener::open(&file);
    Ok(format!("{}\\{}", paths.docs_label, file_name))
}

/// Writes the prescription on screen to a real A4 PDF using WebView2's own layout
/// engine: selectable text, embedded Bangla font, no screenshot.
#[tauri::command]
async fn print_pdf(app: AppHandle, name: String, mode: String) -> Result<String, String> {
    let paths = Paths::resolve();
    paths.ensure_docs()?;
    let file_name = safe_file_name(&name);
    let file = paths.docs.join(&file_name);
    print::pdf(&app, &file)?;
    let _ = mode;
    let _ = opener::open(&file);
    Ok(format!("{}\\{}", paths.docs_label, file_name))
}

/// "Save PDF as…" — Windows' own file dialog, then the same vector PDF.
#[tauri::command]
async fn save_pdf_as(app: AppHandle, name: String) -> Result<String, String> {
    let file_name = safe_file_name(&name);
    let picked = app
        .dialog()
        .file()
        .set_file_name(&file_name)
        .add_filter("PDF", &["pdf"])
        .blocking_save_file();
    let Some(choice) = picked else {
        return Err("Save cancelled.".to_string());
    };
    let path = choice.into_path().map_err(|e| e.to_string())?;
    print::pdf(&app, &path)?;
    let _ = opener::open(&path);
    Ok(path.display().to_string())
}

/// Print… — opens Windows' print dialog for the page (not a browser preview).
#[tauri::command]
async fn print_dialog(app: AppHandle) -> Result<(), String> {
    print::dialog(&app)
}

#[tauri::command]
fn set_window_title(app: AppHandle, title: String) -> Result<(), String> {
    let window = app
        .get_webview_window("main")
        .ok_or("The Rx Pad window is closed.")?;
    window.set_title(&title).map_err(|e| e.to_string())
}

#[tauri::command]
fn open_data_folder(app: AppHandle) -> Result<(), String> {
    let paths = Paths::resolve();
    fs::create_dir_all(&paths.data).map_err(|e| e.to_string())?;
    let _ = app; // keeping the handle in the command signature documents the window scope
    opener::open(&paths.data).map_err(|e| format!("Could not open the folder: {e}"))
}

#[tauri::command]
fn app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

/// Opens the owner website in a second in-app window (never the external browser).
#[tauri::command]
async fn show_site(app: AppHandle, url: String) -> Result<(), String> {
    if !url.starts_with("https://") {
        return Err("Only https:// links can open inside Rx Pad.".to_string());
    }
    let parsed = tauri::Url::parse(&url).map_err(|e| format!("Not a valid address: {e}"))?;
    if parsed.host_str().unwrap_or("").is_empty() {
        return Err("Not a valid address.".to_string());
    }

    if let Some(window) = app.get_webview_window("site") {
        window
            .navigate(parsed)
            .map_err(|e| format!("Could not load the page: {e}"))?;
        let _ = window.show();
        let _ = window.set_focus();
        return Ok(());
    }

    let window = WebviewWindowBuilder::new(&app, "site", WebviewUrl::External(parsed))
        .title("Rx Pad — owner site")
        .inner_size(1180.0, 820.0)
        .min_inner_size(820.0, 600.0)
        .build()
        .map_err(|e| format!("Could not open the window: {e}"))?;
    #[cfg(windows)]
    {
        // Back / Forward / Reload / Close live in this window's menu bar: without a
        // menu a second window has no way out except the title-bar X.
        if let Ok(site) = menu::site_menu(&app) {
            let _ = window.set_menu(site);
        }
    }
    Ok(())
}

#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
    if !url.starts_with("https://") && !url.starts_with("http://") {
        return Err("Only web links can open in a browser.".to_string());
    }
    opener::open(url).map_err(|e| format!("Could not open the link: {e}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();

    #[cfg(windows)]
    {
        // Must be the first plugin registered. A second launch focuses the open window
        // instead of letting two copies fight over the same WebView2 profile.
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }));
    }

    builder
        .plugin(tauri_plugin_dialog::init())
        .on_menu_event(|app, event| {
            let id = event.id().as_ref().to_string();
            if id.starts_with("site-") {
                #[cfg(windows)]
                menu::handle_site_menu(app, &id);
                return;
            }
            match id.as_str() {
                "about" => {
                    app.dialog()
                        .message(format!(
                            "Rx Pad {}\nOffline prescriptions for Windows.\n\nData: {}",
                            env!("CARGO_PKG_VERSION"),
                            Paths::resolve().data.display()
                        ))
                        .title("About Rx Pad")
                        .show(|_| {});
                }
                "data-folder" => {
                    let paths = Paths::resolve();
                    let _ = fs::create_dir_all(&paths.data);
                    let _ = opener::open(&paths.data);
                }
                action => {
                    // Everything else belongs to the page, which knows what is open.
                    let _ = app.emit("rx-menu", action.to_string());
                }
            }
        })
        .setup(|app| {
            let paths = Paths::resolve();
            let seed = paths.seed();
            // Injected before any app script, so `RxNative.deviceSeed()` can stay synchronous.
            let init = format!(
                "window.__RX_DEVICE_SEED = {}; window.__RX_DATA_DIR = {}; window.__RX_DOCS_LABEL = {};",
                js_string(&seed),
                js_string(&paths.data.display().to_string()),
                js_string(&paths.docs_label),
            );

            let window = WebviewWindowBuilder::new(
                app.handle(),
                "main",
                WebviewUrl::App("index.html".into()),
            )
            .title("Rx Pad")
            .inner_size(1180.0, 840.0)
            .min_inner_size(880.0, 620.0)
            .menu(menu::main_menu(app.handle())?)
            .center()
            // Pinned before the webview exists: IndexedDB and localStorage live here.
            .data_directory(paths.webview.clone())
            .initialization_script(&init)
            .build()?;
            let _ = window.set_focus();
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            device_seed,
            save_text,
            save_pdf,
            print_pdf,
            save_pdf_as,
            print_dialog,
            set_window_title,
            open_data_folder,
            app_version,
            show_site,
            open_url
        ])
        .run(tauri::generate_context!())
        .expect("error while running Rx Pad");
}
