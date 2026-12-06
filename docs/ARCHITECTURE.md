# Architecture

Rx Pad (RxBN) is one codebase that ships the same app on three surfaces: an
online web app backed by Supabase, an offline Android app, and an offline
Windows app, the last two both running with no network at all.

```mermaid
flowchart LR
    subgraph shared ["Shared code"]
        PAD[src/components/PrescriptionPad]
        LIB[src/lib — license, rx-pdf, formatting]
    end
    subgraph web ["Online web app (TanStack Start)"]
        SR[src/routes — SSR + server functions]
        SB[(Supabase: auth, prescriptions, medicine_catalog, licenses)]
    end
    subgraph off ["Offline app"]
        OFF[offline/ — Vite config, Dexie IndexedDB, bundled catalog]
        SHELL[android-shell/ — Capacitor 6 wrapper, native print/PDF bridge]
    end
    PAD --> SR --> SB
    PAD --> OFF --> SHELL
    LIB --> SR
    LIB --> OFF
```

## The two modes

**Online web app.** TanStack Start (SSR) with server functions in
`src/lib/*.server.ts` and `*.functions.ts`. Supabase handles auth and data;
row-level security is the real access control, so the client only ever holds
the publishable key. Configuration comes from `VITE_SUPABASE_*` environment
variables (see `.env.example`).

**Offline Android app.** Built by `vite.offline.config.ts` into
`dist-offline/`, then copied into `android-shell/www/` and wrapped by
Capacitor. It reuses the same prescription pad component but:

- stores data locally in IndexedDB via Dexie (`offline/db.ts`);
- imports a bundled medicine catalog (`offline/public/medicines.json`,
  committed: 18,240 DGDA-registered products — see `MEDICINE_DATA.md`) and a
  facility directory (`offline/public/directory.json`, 3,004 entries). The
  website's shared `provider_directory` table holds those facilities plus 5,166
  crawled doctors (8,170 rows); the phone only carries the bundled subset.
- never imports server functions or the Supabase client — enforced by
  convention and review, because the build must produce zero network calls
  beyond the optional owner sign-in URL (`VITE_ONLINE_URL`).

## Licensing (offline)

Licenses are Ed25519-signed, device-bound keys in Crockford base32
(`src/lib/license.ts`): an 8-byte payload (device code, plan, expiry, version)
plus a 64-byte signature, grouped and rendered as a shareable key.

- The signing seed (`LICENSE_SIGNING_SEED`) is hashed to a 32-byte Ed25519
  seed and used **only inside admin-gated server functions**
  (`src/lib/license.functions.ts`). Generate/rotate key pairs with
  `node --experimental-strip-types tools/keygen.ts`; the derivation there matches the server exactly.
- The app embeds only the public key (`offline/license-public-key.ts`) and
  verifies locally, so activation works fully offline.
- Expiry is measured in days after 2026-01-01; a `FFFFFFFF` device code is the
  master key that activates any device.

## Android shell details

- Printing: the main WebView cannot print a single element, so the app renders
  a standalone A4 HTML page and hands it to `RxNative.printHtml`, which loads
  it in an offscreen WebView served by Capacitor's local server.
- PDF: Android print can fail silently, so the same prescription is also
  rendered in-page to PDF (`src/lib/rx-pdf.ts`, html2canvas-pro + jsPDF) and
  saved through `RxNative.savePdfBase64`.
- Signing: release builds use the owner's keystore, provided as
  `RXPAD_KEYSTORE` (absolute path) and `RXPAD_KEYSTORE_PASSWORD` (plus optional
  `RXPAD_KEY_ALIAS` and `RXPAD_KEY_PASSWORD`). The same key must sign every
  release so updates install over prior versions.

## Windows shell details (`windows-shell/`)

- Tauri 2 wraps the same `dist-offline/` bundle via `node tools/build-windows.ts --build`
  and `windows-shell/shell/rx-native.js`.
- Ships both a lightweight NSIS installer (`RxPad-Setup-<version>.exe` using
  WebView2 `downloadBootstrapper`) and a portable zip (`RxPad-Portable-<version>.zip`
  with `portable.txt` storing data in `RxPad-data\`).

## Build configs

`vite.config.ts` (web) is an explicit TanStack Start + nitro
(cloudflare-module preset) config: it supplies the plugin chain that the app
needs and nothing else. No wrapper package, so there is nothing to add
manually. The offline config is standalone and depends on none of that.
