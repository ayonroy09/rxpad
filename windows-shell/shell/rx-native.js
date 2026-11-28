/* Rx Pad Windows bridge — injected before the app's module scripts.
 *
 * Defines `window.RxNative`, the same surface the Android shell exposes
 * (android-shell/android/app/src/main/java/com/rxpad/offline/MainActivity.java).
 * Outside the Tauri shell this file does nothing, so the same bundle keeps its
 * browser behaviour.
 */
(function () {
  var tauri = window.__TAURI__;
  if (!tauri || !tauri.core || typeof tauri.core.invoke !== "function") return;

  var invoke = tauri.core.invoke;
  var docsLabel = window.__RX_DOCS_LABEL || "Documents\\RxPad";

  function reportPdfSaved(reqId, ok, result) {
    try {
      if (typeof window.__rxOnPdfSaved === "function") {
        window.__rxOnPdfSaved(reqId, ok, result);
      }
    } catch (e) {
      /* the app moved on without us */
    }
  }

  window.RxNative = {
    // Synchronous on Android; the seed is injected by Rust before page load.
    deviceSeed: function () {
      return window.__RX_DEVICE_SEED || "";
    },

    // Backups: written by Rust; the resolved path is what the toast shows, and a failed
    // write rejects so the app can report it instead of a path that does not exist.
    saveFileAsync: function (name, text) {
      return invoke("save_text", { name: name, contents: text }).then(function (where) {
        return String(where || docsLabel + "\\" + name);
      });
    },

    // Print the app's own print-only layout: same document and origin, so the
    // Bangla webfont and every stylesheet resolve exactly as they do on screen.
    printHtml: function (_html, _name) {
      document.body.classList.add("printing-rx");
      var done = function () {
        document.body.classList.remove("printing-rx");
        window.removeEventListener("afterprint", done);
      };
      window.addEventListener("afterprint", done);
      setTimeout(function () {
        window.__rxPrintStarted = true;
        try {
          if (typeof window.__rxOnPrintEvent === "function") {
            window.__rxOnPrintEvent(true, "Print dialog opened");
          }
          window.print();
        } catch (e) {
          window.__rxPrintFailed = String(e);
          if (typeof window.__rxOnPrintEvent === "function") {
            window.__rxOnPrintEvent(false, String(e));
          }
        }
        setTimeout(done, 60000);
      }, 80);
    },

    // Prescription PDFs: html2canvas -> jsPDF in the page, then Rust writes and opens it.
    savePdfBase64Async: function (reqId, name, base64, mode) {
      invoke("save_pdf", { name: name, base64: base64, mode: mode })
        .then(function (where) {
          reportPdfSaved(reqId, true, String(where || docsLabel + "\\" + name));
        })
        .catch(function (error) {
          reportPdfSaved(reqId, false, String(error && error.message ? error.message : error));
        });
    },

    // The owner's admin site, in a second in-app window.
    showSite: function (url) {
      invoke("show_site", { url: url }).catch(function (error) {
        console.error("Rx Pad: could not open the owner site", error);
      });
    },

    openExternal: function (url) {
      invoke("open_url", { url: url }).catch(function () {});
    },
  };
})();
