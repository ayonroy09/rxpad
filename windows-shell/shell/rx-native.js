/* Rx Pad Windows bridge — injected before the app's module scripts.
 *
 * Defines `window.RxNative`, the same surface the Android shell exposes
 * (android-shell/android/app/src/main/java/com/rxpad/offline/MainActivity.java),
 * plus the parts that only make sense on a desktop: the menu bar, native print
 * and PDF through WebView2, and Windows' own file dialogs.
 */
(function () {
  var tauri = window.__TAURI__;
  if (!tauri || !tauri.core) return;
  var invoke = tauri.core.invoke;

  function appVersionText() {
    return window.__RX_DOCS_LABEL ? "Documents\\" + window.__RX_DOCS_LABEL : "Documents";
  }

  /* The app draws the prescription in `.rx-print-portal`; the print rules only
   * take effect while this class is on <body>, and they affect paper only. */
  function withPrintLayout(work) {
    document.body.classList.add("printing-rx");
    return Promise.resolve()
      .then(work)
      .finally(function () {
        // Give the print engine a moment to snapshot the page, then put the app back.
        setTimeout(function () {
          document.body.classList.remove("printing-rx");
        }, 1500);
      });
  }

  window.RxNative = {
    platform: "windows",
    nativePrint: true,

    deviceSeed: function () {
      return String(window.__RX_DEVICE_SEED || "");
    },

    /* Windows has no share sheet: the file is written and opened. */
    savePdfBase64Async: function (reqId, name, base64, mode) {
      return invoke("save_pdf", { name: name, base64: base64, mode: mode || "open" })
        .then(function (saved) {
          return String(saved);
        })
        .catch(function (error) {
          window.__rxPrintFailed = String(error);
          throw error;
        });
    },

    /* A real A4 PDF from the page itself — WebView2 lays out the paper, so the
     * text stays selectable and Bangla keeps its shaping. */
    savePdfNative: function (name) {
      return withPrintLayout(function () {
        return invoke("print_pdf", { name: name, mode: "open" });
      }).then(function (saved) {
        return String(saved);
      });
    },

    /* "Save PDF as…" — Windows' own Save dialog first. */
    savePdfAsNative: function (name) {
      return withPrintLayout(function () {
        return invoke("save_pdf_as", { name: name });
      }).then(function (saved) {
        return String(saved);
      });
    },

    /* Print… — Windows' print dialog, not a browser preview. */
    printHtml: function (html, name) {
      var _ = html, __ = name;
      return withPrintLayout(function () {
        return invoke("print_dialog");
      })
        .then(function () {
          return true;
        })
        .catch(function (error) {
          window.__rxPrintFailed = String(error);
          return false;
        });
    },

    saveFileAsync: function (name, text) {
      return invoke("save_text", { name: name, contents: text }).then(function (saved) {
        return String(saved);
      });
    },

    saveFile: function (name, text) {
      return invoke("save_text", { name: name, contents: text });
    },

    showSite: function (url) {
      invoke("show_site", { url: url }).catch(function (error) {
        window.__rxSiteFailed = String(error);
      });
    },

    openExternal: function (url) {
      invoke("open_url", { url: url });
    },

    setTitle: function (title) {
      invoke("set_window_title", { title: String(title) });
    },

    appVersion: function () {
      return invoke("app_version");
    },

    dataLabel: function () {
      return appVersionText();
    },

    openDataFolder: function () {
      invoke("open_data_folder");
    },
  };

  /* The menu bar lives in Rust; each item arrives here as an action name the app
   * handles the same way it handles a button. */
  if (tauri.event && tauri.event.listen) {
    tauri.event.listen("rx-menu", function (event) {
      if (typeof window.__rxOnMenu === "function") window.__rxOnMenu(String(event.payload));
    });
  }

  /* A native program does not offer the browser's right-click menu. */
  document.addEventListener("contextmenu", function (event) {
    if (!event.target || !event.target.closest || !event.target.closest("input, textarea")) {
      event.preventDefault();
    }
  });
})();
