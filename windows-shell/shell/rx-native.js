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

  function dataLabel() {
    return String(window.__RX_DOCS_LABEL || "Documents\\RxPad");
  }

  function waitReadyForPrint() {
    var fontsReady =
      document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    var imgs = Array.prototype.slice.call(document.querySelectorAll(".rx-print-portal img"));
    var imgsReady = Promise.all(
      imgs.map(function (img) {
        if (img.complete) return Promise.resolve();
        return new Promise(function (resolve) {
          var t = setTimeout(resolve, 1500);
          img.addEventListener(
            "load",
            function () {
              clearTimeout(t);
              resolve();
            },
            { once: true },
          );
          img.addEventListener(
            "error",
            function () {
              clearTimeout(t);
              resolve();
            },
            { once: true },
          );
        });
      }),
    );
    return Promise.all([fontsReady, imgsReady]).then(function () {
      return new Promise(function (resolve) {
        requestAnimationFrame(function () {
          requestAnimationFrame(resolve);
        });
      });
    });
  }

  /* The app draws the prescription in `.rx-print-portal`; the print rules only
   * take effect while this class is on <body>, and they affect paper only. */
  function withPrintLayout(work, keepOpenForDialog) {
    document.body.classList.add("printing-rx");
    var cleaned = false;
    var safetyTimer = 0;
    function cleanup() {
      if (cleaned) return;
      cleaned = true;
      clearTimeout(safetyTimer);
      window.removeEventListener("afterprint", cleanup);
      window.removeEventListener("focus", onFocus);
      document.body.classList.remove("printing-rx");
    }
    function onFocus() {
      setTimeout(cleanup, 400);
    }
    if (keepOpenForDialog) {
      window.addEventListener("afterprint", cleanup);
      window.addEventListener("focus", onFocus);
      safetyTimer = setTimeout(cleanup, 60000);
    }
    return waitReadyForPrint()
      .then(work)
      .then(function (result) {
        if (!keepOpenForDialog) setTimeout(cleanup, 400);
        return result;
      })
      .catch(function (err) {
        cleanup();
        throw err;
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
      var _ = html,
        __ = name;
      return withPrintLayout(function () {
        return invoke("print_dialog");
      }, true)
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
      return dataLabel();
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
