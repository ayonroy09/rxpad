package com.rxpad.offline;

import android.content.ContentValues;
import android.content.ClipData;
import androidx.activity.OnBackPressedCallback;
import android.webkit.WebResourceError;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends BridgeActivity {
    /** Kept as a field so the offscreen print page isn't garbage-collected mid-print. */
    private WebView printView;
    /** The in-app website dialog (showSite) and its WebView, so Back can close it. */
    private android.app.Dialog siteDialog;
    private WebView siteView;
    private final ExecutorService pdfExecutor = Executors.newSingleThreadExecutor();
    private volatile boolean destroyed = false;

    private static String sanitizeFilename(String raw, String fallback, String requiredExt) {
        String name = raw == null ? "" : raw.replace("/", "").replace("\\", "");
        name = name.replaceAll("[^A-Za-z0-9_. -]", "_").replaceAll("^[._\\s]+", "").trim();
        if (!requiredExt.isEmpty() && name.toLowerCase(java.util.Locale.ROOT).endsWith(requiredExt)) {
            name = name.substring(0, name.length() - requiredExt.length());
        }
        if (name.length() > 80) name = name.substring(0, 80);
        if (name.trim().isEmpty()) name = fallback;
        return name + requiredExt;
    }

    private void destroyPrintView() {
        if (printView == null) return;
        printView.stopLoading();
        printView.setWebViewClient(null);
        android.view.ViewGroup parent = (android.view.ViewGroup) printView.getParent();
        if (parent != null) parent.removeView(printView);
        printView.destroy();
        printView = null;
    }

    /**
     * A4 at 96 dpi — the size the print page is written for (210mm × 297mm).
     * Android renders a print job from the WebView's own layout, so the page
     * needs a real size to be measured at.
     */
    private int[] a4Pixels() {
        float pxPerMm = 96f / 25.4f;
        return new int[] {Math.round(210f * pxPerMm), Math.round(297f * pxPerMm)};
    }

    /** Attaches the print page below the app view and forces a measure/layout pass. */
    private void attachAndLayout(WebView view) {
        int[] size = a4Pixels();
        android.view.ViewGroup root = findViewById(android.R.id.content);
        if (root != null && view.getParent() == null) {
            // Index 0 puts it behind the app's own WebView: attached and laid out
            // (which printing requires) without flashing over the screen.
            root.addView(view, 0, new android.widget.FrameLayout.LayoutParams(size[0], size[1]));
        }
        int wSpec = android.view.View.MeasureSpec.makeMeasureSpec(size[0], android.view.View.MeasureSpec.EXACTLY);
        int hSpec = android.view.View.MeasureSpec.makeMeasureSpec(size[1], android.view.View.MeasureSpec.EXACTLY);
        view.measure(wSpec, hSpec);
        view.layout(0, 0, size[0], size[1]);
    }

    private void notifyPrintEvent(boolean ok, String message) {
        if (destroyed) return;
        getBridge().getWebView().evaluateJavascript(
            "window.__rxPrintStarted=" + ok + ";window.__rxPrintFailed=" + (!ok)
            + ";if(typeof window.__rxOnPrintEvent==='function')window.__rxOnPrintEvent("
            + ok + "," + JSONObject.quote(message == null ? "" : message) + ")", null);
    }

    private void prunePdfCache(File dir) {
        File[] files = dir.listFiles((d, name) -> name.toLowerCase(java.util.Locale.ROOT).endsWith(".pdf"));
        if (files == null) return;
        Arrays.sort(files, (a, b) -> Long.compare(b.lastModified(), a.lastModified()));
        for (int i = 5; i < files.length; i++) files[i].delete();
    }

    @Override
    public void onDestroy() {
        destroyed = true;
        if (siteDialog != null) { siteDialog.dismiss(); siteDialog = null; siteView = null; }
        destroyPrintView();
        pdfExecutor.shutdown();
        super.onDestroy();
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getBridge().getWebView().addJavascriptInterface(new RxNative(), "RxNative");
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (siteDialog != null) {
                    if (siteView != null && siteView.canGoBack()) { siteView.goBack(); return; }
                    siteDialog.dismiss();
                    return;
                }
                WebView wv = getBridge().getWebView();
                wv.evaluateJavascript("(typeof window.__rxBack === 'function' && window.__rxBack()) ? 'y' : 'n'", value -> {
                    if ("\"y\"".equals(value) || destroyed) return;
                    if (wv.canGoBack()) { wv.goBack(); return; }
                    finish();
                });
            }
        });
    }

    private void startPrint(final String html, final String rawName) {
        if (destroyed) return;
        destroyPrintView();
        final String name = sanitizeFilename(rawName, "Prescription", "");
        final WebView view = new WebView(this);
        WebSettings s = view.getSettings();
        s.setJavaScriptEnabled(false);
        s.setAllowFileAccess(false);
        view.setWebViewClient(new WebViewClient() {
            private boolean started = false;
            private boolean failed = false;
            @Override
            public void onReceivedError(WebView v, WebResourceRequest request, WebResourceError error) {
                if (!request.isForMainFrame() || v != printView || failed) return;
                failed = true;
                notifyPrintEvent(false, error.getDescription().toString());
            }
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
            // Serve the app's bundled files (styles, fonts, watermark images) to the print page.
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return getBridge().getLocalServer().shouldInterceptRequest(r);
            }
            @Override
            public void onPageFinished(WebView v, String url) {
                if (started || failed || destroyed || v != printView) return;
                started = true;
                // Give images (logo/watermark) a moment to decode before snapshotting.
                v.postDelayed(() -> {
                    if (failed || destroyed || v != printView) return;
                    try {
                        PrintManager pm = (PrintManager) getSystemService(PRINT_SERVICE);
                        if (pm == null) throw new IllegalStateException("Printing is not available on this phone");
                        // Printing reads the WebView's laid-out content; measure again
                        // now that the page has settled so nothing is cut off.
                        attachAndLayout(v);
                        PrintDocumentAdapter base = v.createPrintDocumentAdapter(name);
                        PrintDocumentAdapter adapter = new PrintDocumentAdapter() {
                            @Override
                            public void onLayout(PrintAttributes oldAttributes, PrintAttributes newAttributes,
                                                 android.os.CancellationSignal signal,
                                                 LayoutResultCallback callback, Bundle extras) {
                                base.onLayout(oldAttributes, newAttributes, signal, callback, extras);
                            }

                            @Override
                            public void onWrite(android.print.PageRange[] pages,
                                                android.os.ParcelFileDescriptor destination,
                                                android.os.CancellationSignal signal,
                                                WriteResultCallback callback) {
                                base.onWrite(pages, destination, signal, callback);
                            }

                            @Override
                            public void onFinish() {
                                base.onFinish();
                                // The print service has taken the pages; drop the offscreen page.
                                runOnUiThread(MainActivity.this::destroyPrintView);
                            }
                        };
                        PrintAttributes attrs = new PrintAttributes.Builder()
                                .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                                .setColorMode(PrintAttributes.COLOR_MODE_COLOR)
                                .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                                .build();
                        pm.print(name, adapter, attrs);
                        // Tell the page the print screen opened, so it doesn't fall back to the PDF viewer.
                        notifyPrintEvent(true, "Print screen opened");
                    } catch (Exception e) {
                        notifyPrintEvent(false, e.getMessage());
                        Toast.makeText(MainActivity.this, "Could not open print: " + e.getMessage(), Toast.LENGTH_LONG).show();
                    }
                }, 600);
            }
        });
        printView = view;
        attachAndLayout(view);
        view.loadDataWithBaseURL("https://localhost/", html, "text/html", "UTF-8", null);
    }

    public class RxNative {
        /** Prints a standalone A4 HTML document (only the prescription) via Android's print screen. "Save as PDF" is offered there. */
        @JavascriptInterface
        public void printHtml(final String html, final String name) {
            runOnUiThread(() -> {
                try { startPrint(html, name); }
                catch (Exception e) { notifyPrintEvent(false, e.getMessage()); }
            });
        }

        /** Legacy: prints the whole app screen. Kept for compatibility. */
        @JavascriptInterface
        public void print(final String rawName) {
            runOnUiThread(() -> {
                final String name = sanitizeFilename(rawName, "Prescription", "");
                WebView webView = getBridge().getWebView();
                PrintManager pm = (PrintManager) getSystemService(PRINT_SERVICE);
                if (pm == null) { notifyPrintEvent(false, "Printing is not available on this phone"); return; }
                PrintAttributes attrs = new PrintAttributes.Builder()
                        .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                        .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                        .build();
                try {
                    pm.print(name, webView.createPrintDocumentAdapter(name), attrs);
                    notifyPrintEvent(true, "Print screen opened");
                } catch (Exception e) { notifyPrintEvent(false, e.getMessage()); }
            });
        }

        /** Saves on the JavaScript bridge thread for older clients. */
        @JavascriptInterface
        public String savePdfBase64(String name, String base64, String mode) {
            return writeAndPresentPdf(name, base64, mode);
        }

        @JavascriptInterface
        public void savePdfBase64Async(final String reqId, final String name, final String base64, final String mode) {
            if (destroyed) return;
            pdfExecutor.execute(() -> {
                final String result = writeAndPresentPdf(name, base64, mode);
                final boolean ok = !result.startsWith("Could not");
                runOnUiThread(() -> {
                    if (destroyed) return;
                    getBridge().getWebView().evaluateJavascript(
                        "if(typeof window.__rxOnPdfSaved==='function')window.__rxOnPdfSaved("
                        + JSONObject.quote(reqId) + "," + ok + "," + JSONObject.quote(result) + ")", null);
                });
            });
        }

        private synchronized String writeAndPresentPdf(String rawName, String base64, String mode) {
            try {
                final String name = sanitizeFilename(rawName, "Prescription", ".pdf");
                byte[] data = android.util.Base64.decode(base64, android.util.Base64.DEFAULT);
                String where = "app storage";
                if (Build.VERSION.SDK_INT >= 29) {
                    try {
                        ContentValues v = new ContentValues();
                        v.put(MediaStore.Downloads.DISPLAY_NAME, name);
                        v.put(MediaStore.Downloads.MIME_TYPE, "application/pdf");
                        v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/RxPad");
                        Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                        if (uri != null) {
                            try (OutputStream os = getContentResolver().openOutputStream(uri)) {
                                if (os == null) throw new IllegalStateException("Cannot write PDF");
                                os.write(data);
                            }
                            where = "Downloads/RxPad/" + name;
                        }
                    } catch (Exception ignored) { }
                }
                // Share/open from a private copy via FileProvider — works on every Android version.
                File dir = new File(getCacheDir(), "pdf");
                if (!dir.isDirectory() && !dir.mkdirs()) throw new IllegalStateException("Cannot create PDF cache");
                File f = new File(dir, name);
                try (FileOutputStream os = new FileOutputStream(f)) { os.write(data); }
                f.setLastModified(System.currentTimeMillis());
                prunePdfCache(dir);
                final Uri shareUri = androidx.core.content.FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".fileprovider", f);
                final boolean open = "open".equals(mode);
                runOnUiThread(() -> {
                    if (destroyed) return;
                    try {
                        android.content.Intent i;
                        if (open) {
                            i = new android.content.Intent(android.content.Intent.ACTION_VIEW);
                            i.setDataAndType(shareUri, "application/pdf");
                        } else {
                            i = new android.content.Intent(android.content.Intent.ACTION_SEND);
                            i.setType("application/pdf");
                            i.putExtra(android.content.Intent.EXTRA_STREAM, shareUri);
                        }
                        i.setClipData(ClipData.newRawUri(name, shareUri));
                        i.addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivity(android.content.Intent.createChooser(i, open ? "Open PDF with" : "Share prescription PDF"));
                    } catch (Exception e) {
                        Toast.makeText(MainActivity.this, "PDF saved, but no app found to open it. Install a PDF viewer.", Toast.LENGTH_LONG).show();
                    }
                });
                return where;
            } catch (Exception e) {
                return "Could not save PDF: " + e.getMessage();
            }
        }

        @JavascriptInterface
        public String deviceSeed() {
            String id = Settings.Secure.getString(getContentResolver(), Settings.Secure.ANDROID_ID);
            return id == null ? "" : id;
        }

        /** Opens a URL inside the app: a full-screen dialog WebView, not the system browser. */
        @JavascriptInterface
        public void showSite(String url) {
            if (url == null || !url.startsWith("https://")) return;
            runOnUiThread(() -> {
                if (destroyed) return;
                if (siteDialog != null) {
                    if (siteView != null) siteView.loadUrl(url);
                    return;
                }
                WebView wv = new WebView(MainActivity.this);
                wv.getSettings().setJavaScriptEnabled(true);
                wv.getSettings().setDomStorageEnabled(true);
                wv.setWebViewClient(new WebViewClient());
                siteDialog = new android.app.Dialog(MainActivity.this, android.R.style.Theme_NoTitleBar_Fullscreen);
                siteDialog.setContentView(wv);
                siteDialog.setOnDismissListener(d -> { siteDialog = null; siteView = null; });
                siteDialog.show();
                siteView = wv;
                wv.loadUrl(url);
            });
        }

        @JavascriptInterface
        public String saveFile(String rawName, String text) {
            try {
                final String name = sanitizeFilename(rawName, "Backup", ".json");
                byte[] data = text.getBytes(StandardCharsets.UTF_8);
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.Downloads.DISPLAY_NAME, name);
                    v.put(MediaStore.Downloads.MIME_TYPE, "application/json");
                    v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/RxPad");
                    Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    if (uri == null) throw new IllegalStateException("Downloads folder unavailable");
                    try (OutputStream os = getContentResolver().openOutputStream(uri)) {
                        if (os == null) throw new IllegalStateException("Cannot write file");
                        os.write(data);
                    }
                    return "Downloads/RxPad/" + name;
                }
                File dir = new File(getExternalFilesDir(null), "backups");
                dir.mkdirs();
                File f = new File(dir, name);
                try (FileOutputStream os = new FileOutputStream(f)) { os.write(data); }
                return f.getAbsolutePath();
            } catch (Exception e) {
                return "Could not save: " + e.getMessage();
            }
        }
    }
}
