# Rx Pad for Windows

The same offline app as the Android build (`dist-offline/`), wrapped in a
Tauri 2 shell that runs on Windows 10/11. Everything that works with no network
on the phone works here: prescriptions, patients, visits, the medicine catalog,
the clinic directory, Bangla fields, signed data packs, encrypted `.rxbak`
backups, PDFs, printing and license activation.

There is no server, no installer script that phones home, and no account needed
to use the pad.

---

## 1. What ships

The CI workflow `.github/workflows/windows.yml` produces two artifacts per build:

| Artifact | What it is | Where data lives |
| --- | --- | --- |
| `RxPad-Setup-<version>.exe` | NSIS installer, per-user (no admin rights), Start-menu shortcut, uninstaller | `%APPDATA%\RxPad` |
| `RxPad-Portable-<version>.zip` | Unzip anywhere, run `RxPad.exe`; the zip contains `portable.txt` | `RxPad-data\` beside the exe |

Tauri names the raw NSIS output after the product name (`Rx Pad_3.0.2_x64-setup.exe`);
the workflow copies it to the space-free `RxPad-Setup-<version>.exe`, so the
download URL and the README links need no escaping. The setup file is ~300 MB
because it carries the full WebView2 offline installer.

The published downloads live on
[the releases page](https://github.com/ayonroy09/rxpad/releases). 3.0.5 is the
current one, published in
[`windows-v3.0.5`](https://github.com/ayonroy09/rxpad/releases/tag/windows-v3.0.5)
as `RxPad-Setup-3.0.5.exe` and `RxPad-Portable-3.0.5.zip`, built from commit
`6208824` by run `46218285266`. Each Windows release keeps the Android APK out of
it: Android ships under the `v3.x` tags, and `v3.0.5` carries only the APK.

3.0.5 carries the two fixes that first shipped on Android in the `v3.0.5` APK:

- The printed sheet uses the preview's own geometry. `src/styles.css` sets the A4
  padding once (8 mm top/sides, 6 mm bottom) with 13 px / 12 px type, and print
  media no longer overrides it with a 2 mm inset and 14.5 px / 13 px, so paper
  matches the pad on screen.
- "Duplicate profile" writes " (copy)" to the profile label only, never to
  `name_en`, which is the field the pad prints.

3.0.4 carried the licensing repair (one active master key covers every device;
revoke, restore and delete are separate actions). 3.0.3 carried the menu repair
(`menu.rs` sent `new-rx` / `print-rx` while the app answered `new` / `print`, so
File › New prescription and Print… only showed "Open a prescription first";
both sides now share `offline/menu-actions.ts`) and baked the public Supabase URL
and publishable key at CI build time, read from `<site>/api/config`, so sign-in
no longer waits for that round trip.

The version lives in `windows-shell/src-tauri/tauri.conf.json` and `Cargo.toml`.
A Linux workspace cannot produce a trustworthy `.exe`, so the files come from the
`windows-build` run for that commit. A manual (`workflow_dispatch`) run publishes
`windows-v<version>` itself, so no one has to run `gh release create` by hand;
the release event then rebuilds the same commit once more and overwrites the
assets with identical bytes.

3.0.5 came from `windows-build` run `46218285266` (manual dispatch) on `6208824`:

| File | Size | SHA-256 |
| --- | --- | --- |
| `RxPad-Setup-3.0.5.exe` | 301,438,044 B | `9867be7f7834c1092d99e323ea19c69285c8d3e8d81a79dcd7d6a220135063d0` |
| `RxPad-Portable-3.0.5.zip` | 3,553,317 B | `2a89af1430244dbfae16651a5f6ba26a0b694b483880c410d0e7fbb0012b33fd` |

3.0.4 came from `windows-build` run `46175615912` on `cfd77e2`:

| File | Size | SHA-256 |
| --- | --- | --- |
| `RxPad-Setup-3.0.4.exe` | 301,436,213 B | `bb3c5b708b81fd97c2a22b5fad52f9decbfc6b7f672b6990b216ca6f4742c38c` |
| `RxPad-Portable-3.0.4.zip` | 3,553,265 B | `d921f48a152f84d869f5a83dfd8a6c0ff1d13fce28e4795562e92eb0957c85a4` |

3.0.3 came from `windows-build` run `46165769283` (manual dispatch) on `63c4019`:

| File | Size | SHA-256 |
| --- | --- | --- |
| `RxPad-Setup-3.0.3.exe` | 301,438,148 B | `960ddb8e7b0651626847b008e7235b59ef774e2317da68600800dda7ab2e80a9` |
| `RxPad-Portable-3.0.3.zip` | 3,552,935 B | `983aabb97227f4d7005ca0153725225f8a11e613fea31637da62fbae1ba0bf85` |

3.0.2 (clinic artwork fix) came from
`windows-build` run `46159321440` (run 13) on `01d1ea3`:

| File | Size | SHA-256 |
| --- | --- | --- |
| `RxPad-Setup-3.0.2.exe` | 301,435,613 B | `48c00adda8c1651c2b9825f2135fa18179bc1c5da42107bb02abb6a0717e8d07` |
| `RxPad-Portable-3.0.2.zip` | 3,552,550 B | `7795c8915eaa4d35c7e666a80a3931dbe76dff2572dc29570707a25f51d27110` |

Publishing a release also starts a fresh `windows-build` run, which rebuilds and
re-attaches both files; either copy is the same commit.

Both install over a previous version without touching data. The uninstaller
removes the program, not `%APPDATA%\RxPad`.

## 2. Layout of the code

```
windows-shell/
  src-tauri/
    src/lib.rs              Rust: paths, device seed, save commands, owner-site window
    src/main.rs             Windows entry point (no console window in release)
    tauri.conf.json         product name, NSIS bundling, WebView2 offline installer
    capabilities/           what the two windows are allowed to call
    icons/                  app icon (also the APK launcher icon)
  shell/rx-native.js        window.RxNative — the bridge the web app already speaks
  PORTABLE-README.txt       shipped inside the portable zip
tools/build-windows.ts      copies dist-offline → windows-shell/web and injects the bridge
```

`windows-shell/web/` and `src-tauri/target/` are generated and git-ignored.

## 3. How the web app and the shell meet

The app never calls Tauri directly. It calls `window.RxNative`, which the Android
shell also provides, and the shim defines that object only when
`window.__TAURI__` exists. In a plain browser the shim does nothing, so the same
bundle keeps its browser behaviour in the preview.

| Bridge method | Android (`MainActivity.java`) | Windows (`lib.rs` + shim) |
| --- | --- | --- |
| `deviceSeed()` | Android ID, synchronous | `MachineGuid` from the registry, injected into the page before app scripts so it can stay synchronous; falls back to a persisted id in the data folder |
| `saveFile(...)` | Java writes to Downloads | kept for compatibility; the app now prefers `saveFileAsync` |
| `saveFileAsync(...)` | — | Rust writes the backup, resolves the real path or rejects |
| `printHtml(html, name)` | prints a standalone A4 page in an offscreen WebView | prints the app's own print-only layout with `window.print()` |
| `savePdfBase64Async(...)` | writes and opens the PDF | Rust decodes/writes it, opens it with the default viewer |
| `showSite(url)` | second WebView window | second Tauri window, https only |
| `openExternal(url)` | browser intent | default browser |

`deviceSeed` feeding the licence is what makes licensing identical: the device
code in the app is a hash of the seed, and `MachineGuid` survives app updates
and reinstalls (a wiped Windows profile does not).

### Why printing uses `window.print()`

`src/lib/print-rx.ts` builds a standalone HTML page that links the app's
stylesheets by absolute URL. Printing that page from a `data:`/`file:` document
would drop the `@font-face` for Noto Sans Bengali — prescriptions would print
with boxes instead of Bangla. Instead the shim adds `printing-rx` to `<body>`
(the app's own print CSS, `src/styles.css` → `@media print`) and calls
`window.print()` on the app document, so every font and stylesheet is same-origin.

## 4. Building

On Windows, with Rust + Node + Bun installed:

```powershell
bun install
$env:VITE_ONLINE_URL = "https://ayonroy09-rxpad.royayon01.workers.dev"
bun tools/build-windows.ts --build      # dist-offline → windows-shell/web
cd windows-shell
npm install --global @tauri-apps/cli@^2
tauri build --bundles nsis              # NSIS installer + RxPad.exe
```

### Build settings

`--build` refuses to run without `VITE_ONLINE_URL` (the owner site's **root**
address — `…/auth` is accepted and stripped, because `/api/config` and
`/api/license` live on the root), and the assembler then greps the produced
bundle to prove the address landed. Without it the app opens with
"Online sign-in is not configured in this build" and can never sign in, pull
data, or receive a licence key.

`VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are optional: the app
fetches both from `<site>/api/config` on the first request and caches them, so a
rotated publishable key does not need a rebuild. CI sets only
`VITE_ONLINE_URL`.

Output: `windows-shell/src-tauri/target/release/RxPad.exe` and the installer in
`target/release/bundle/nsis/`.

The normal path is CI: pushing to `master` with changes under `windows-shell/`,
`offline/`, `src/lib/rx-pdf.ts`, `src/lib/print-rx.ts` or `tools/build-windows.ts`
runs the workflow on `windows-latest`. Manual runs: **Actions → windows-build →
Run workflow**. Publishing a GitHub Release attaches both artifacts to it.

The workflow uploads `rxpad-windows-<run number>` as a downloadable artifact
(30-day retention), so an APK-style release tag is not required to get a build.

## 5. Decisions and their reasons

- **Tauri 2, not Electron.** The app is pure web technology; WebView2 is already
  on Windows 10/11. Tauri ships a ~5–10 MB exe instead of ~150 MB of bundled
  Chromium, and gives a second native window for the owner site.
- **WebView2 `offlineInstaller`.** Built into the setup exe (~130 MB), so the
  installer works on a clinic PC that has never been online. Switching to
  `downloadBootstrapper` in `tauri.conf.json` makes a ~10 MB installer that needs
  internet once, if that trade is ever preferred.
- **Per-user NSIS install.** No admin rights, installs over old versions.
  Signing is not configured yet: Windows SmartScreen may warn on first run
  ("unknown publisher"). A self-signed certificate does not fix that; either an
  EV/Azure Trusted Signing certificate or an unsigned build with a SHA-256 in
  the release notes is the honest choice.
- **No auto-update yet.** Update by running the new setup exe; data is kept.
- **Single instance.** `tauri-plugin-single-instance` focuses the open window, so
  two copies never share one WebView2 profile.
- **Desktop layout.** Nothing was changed for desktop: the app already centres
  its content with `max-w-5xl`, so a 1180×840 window (minimum 880×620) shows the
  same phone-shaped pad without stretching it.

## 6. Data, backups, PDFs

- Installed: `%APPDATA%\RxPad` holds IndexedDB/localStorage (`webview\`), the
  fallback device id (`device.id`) and nothing else.
- PDFs and backups: `Documents\RxPad\` (portable: `RxPad-data\Documents\`).
  A backup is a `.json`, or `.rxbak` when a passphrase is set.
- The portable folder must stay on a local disk or USB stick. WebView2 does not
  support its data folder on network shares or FAT32.
- Restoring works the same as on Android: Settings → Backups → Restore.

## 7. Owner sign-in and licensing

"Owner Sign In Online" opens the deployed website's sign-in page in a **second
in-app window**; the sign-in itself, the data pull and the licence issue happen
over REST (`offline/online.ts`), not in that window. Only the site's root address
is baked at build time — the Supabase URL and publishable key are fetched from
`<site>/api/config` on the first request and cached, so a rotated key does not
need a rebuild. After sign-in a key is issued for this PC's device code and
stored; a license key can also be typed in Settings. Revoking a key on the
website stops that PC on its next check.

## 8. Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| Window opens, page blank | WebView2 missing or its folder unwritable (network share/FAT32) — install WebView2 Evergreen, move the folder to a local disk |
| Portable copy uses `%APPDATA%` | `portable.txt` was deleted or the exe was moved away from it |
| Second launch does nothing | Single-instance is working: the first window is focused |
| Bangla prints as boxes | Printing only works from inside the app; the PDF button is the reliable path |
| Installer warns about publisher | Unsigned build — see §5 |
| Data vanished after update | Installed and portable builds keep data in different places; run the same kind of build |

## 9. Verified, and not yet verified

Verified in the repository: `bun test src offline/__tests__` (70 pass),
`bunx tsc --noEmit` (exit 0), `bun tools/build-windows.ts --build` assembles 8
pages/4.4 MB with the bridge in every page, and the workflow/config/TOML/JSON
files parse.

Not verified here: the Rust compile and the actual `.exe`. This workspace is
Linux with crates.io blocked, so the first real proof is the `windows-build`
workflow run on `windows-latest`; a clinic-PC pass (Bangla print, PDF, backup,
install-over-old-version) is still the owner's acceptance test.
