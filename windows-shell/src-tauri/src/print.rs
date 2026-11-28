//! Printing and PDF export through WebView2 itself.
//!
//! The app draws a prescription on screen; WebView2 holds the same document and
//! can lay it out for paper without a second engine. `pdf()` writes a real A4 PDF
//! (selectable text, embedded Bangla font) and `dialog()` opens Windows' own print
//! dialog. Both print media, so the `@media print` rules decide the page.

#[cfg(windows)]
use std::sync::{Arc, Mutex};
#[cfg(windows)]
use std::time::Duration;

use std::path::Path;
use tauri::{AppHandle, Manager};

/// Runs `work` on the webview's own thread and hands back its result. WebView2 is
/// not thread-safe, so every COM call has to happen there.
#[cfg(windows)]
fn on_webview<F>(app: &AppHandle, work: F) -> Result<(), String>
where
    F: FnOnce(
            &webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Controller,
        ) -> Result<(), String>
        + Send
        + 'static,
{
    let window = app
        .get_webview_window("main")
        .ok_or("The Rx Pad window is closed.")?;
    let filled: Arc<Mutex<Option<Result<(), String>>>> = Arc::new(Mutex::new(None));
    let slot = Arc::clone(&filled);
    window
        .with_webview(move |platform| {
            let result = work(&platform.controller());
            if let Ok(mut guard) = slot.lock() {
                *guard = Some(result);
            }
        })
        .map_err(|e| format!("Could not reach the page: {e}"))?;
    filled
        .lock()
        .ok()
        .and_then(|mut guard| guard.take())
        .unwrap_or_else(|| Err("The page did not answer.".to_string()))
}

/// Pumps the window's message loop until the print finishes. WebView2 reports the
/// result through a handler that only runs while messages are being dispatched.
#[cfg(windows)]
fn pump(
    rx: &std::sync::mpsc::Receiver<Result<(), String>>,
    timeout: Duration,
) -> Result<(), String> {
    use std::time::Instant;
    use windows::Win32::UI::WindowsAndMessaging::{
        DispatchMessageW, PeekMessageW, TranslateMessage, MSG, PM_REMOVE,
    };

    let deadline = Instant::now() + timeout;
    loop {
        if let Ok(done) = rx.try_recv() {
            return done;
        }
        if Instant::now() >= deadline {
            return Err("Windows took too long to make the PDF.".to_string());
        }
        unsafe {
            let mut msg = MSG::default();
            while PeekMessageW(&mut msg, None, 0, 0, PM_REMOVE).as_bool() {
                let _ = TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }
        }
        std::thread::sleep(Duration::from_millis(10));
    }
}

/// Writes the current page to `path` as an A4 PDF, margins at the page edge so the
/// prescription can use the whole sheet.
#[cfg(windows)]
pub fn pdf(app: &AppHandle, path: &Path) -> Result<(), String> {
    let target = path.to_path_buf();
    on_webview(app, move |controller| {
        use std::sync::mpsc::channel;
        use webview2_com::Microsoft::Web::WebView2::Win32::{
            ICoreWebView2, ICoreWebView2Environment6, ICoreWebView2PrintSettings, ICoreWebView2_2,
            ICoreWebView2_7,
        };
        use webview2_com::PrintToPdfCompletedHandler;
        use windows::core::{Interface, HSTRING};

        const A4_WIDTH_IN: f64 = 8.27;
        const A4_HEIGHT_IN: f64 = 11.69;

        let (tx, rx) = channel::<Result<(), String>>();
        unsafe {
            let core: ICoreWebView2 = controller.CoreWebView2().map_err(|e| e.message())?;
            let core7: ICoreWebView2_7 = core.cast().map_err(|e| e.message())?;
            let environment: ICoreWebView2Environment6 = core
                .cast::<ICoreWebView2_2>()
                .and_then(|c| c.Environment())
                .and_then(|e| e.cast())
                .map_err(|e| e.message())?;
            let settings: ICoreWebView2PrintSettings =
                environment.CreatePrintSettings().map_err(|e| e.message())?;
            for step in [
                settings.SetPageWidth(A4_WIDTH_IN),
                settings.SetPageHeight(A4_HEIGHT_IN),
                settings.SetMarginTop(0.0),
                settings.SetMarginRight(0.0),
                settings.SetMarginBottom(0.0),
                settings.SetMarginLeft(0.0),
                settings.SetScaleFactor(1.0),
                settings.SetShouldPrintBackgrounds(true),
                settings.SetShouldPrintHeaderAndFooter(false),
            ] {
                step.map_err(|e| e.message())?;
            }

            let handler = PrintToPdfCompletedHandler::create(Box::new(
                move |result: windows::core::Result<()>, written: bool| {
                    let _ = tx.send(if written {
                        Ok(())
                    } else {
                        Err(match result {
                            Err(e) => {
                                format!("Windows could not make the PDF (error {:#x}).", e.code().0)
                            }
                            Ok(()) => {
                                "Windows could not make the PDF (print cancelled).".to_string()
                            }
                        })
                    });
                    Ok(())
                },
            ));
            core7
                .PrintToPdf(
                    &HSTRING::from(target.to_string_lossy().as_ref()),
                    &settings,
                    &handler,
                )
                .map_err(|e| e.message())?;
        }
        pump(&rx, Duration::from_secs(90))
    })
}

/// Opens Windows' own print dialog for the page (the app's print layout is applied
/// by the page before calling this).
#[cfg(windows)]
pub fn dialog(app: &AppHandle) -> Result<(), String> {
    on_webview(app, |controller| {
        use webview2_com::Microsoft::Web::WebView2::Win32::{
            ICoreWebView2, ICoreWebView2_16, COREWEBVIEW2_PRINT_DIALOG_KIND_SYSTEM,
        };
        use windows::core::Interface;

        unsafe {
            let core: ICoreWebView2 = controller.CoreWebView2().map_err(|e| e.message())?;
            let core16: ICoreWebView2_16 = core.cast().map_err(|_| {
                "This Windows build cannot open the print dialog. Install the latest Microsoft Edge WebView2 runtime."
                    .to_string()
            })?;
            core16
                .ShowPrintUI(COREWEBVIEW2_PRINT_DIALOG_KIND_SYSTEM)
                .map_err(|e| e.message())
        }
    })
}

#[cfg(not(windows))]
pub fn pdf(_app: &AppHandle, _path: &Path) -> Result<(), String> {
    Err("Printing to PDF is available in the Windows app.".to_string())
}

#[cfg(not(windows))]
pub fn dialog(_app: &AppHandle) -> Result<(), String> {
    Err("Printing is available in the Windows app.".to_string())
}
