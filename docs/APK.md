# The Android app

`android-shell/` is a Capacitor 6 shell around the offline pad. The pad itself
is `offline/` (built by `vite.offline.config.ts` into `dist-offline/`), so the
phone app never needs a network for its core job.

| Item | Value |
| --- | --- |
| App ID | `com.rxpad.offline` |
| Version | versionName `4.0.0`, versionCode `26` (tag `v4.0.0`) |
| File | `rxpad-v4.0.0-release.apk` (9,991,753 B — distributed via GitHub Releases, not committed into git) |
| SHA-256 | `7f78bf94497c84d102b7c43d5b925244d3e4e15db7add642a64e6466db9a4377` |
| Signing cert SHA-256 | `95d5da2a7721b2b33dff375bd5fb85bbbdbee0860b68e5367fdc10ea32517b36` |
| Min Android | 5.1 (API 22) |

## Install

Download `rxpad-v4.0.0-release.apk` from
<https://github.com/ayonroy09/rxpad/releases> (use an authenticated GitHub account
when the repository is private), and open it on the phone. Allow "install unknown
apps" for the browser/file manager when Android asks.

> **One-time reinstall when upgrading from `3.0.x` -> `4.0.0`:** Previous `3.0.x`
> builds used an external signing key (`69e2d61d…`) whose keystore file was not
> retained in the workspace. `4.0.0` introduces the permanent `rxpad` release
> keystore (`95d5da2a…32517b36`) backed up in GitHub Actions secrets. Back up or
> sync your data on `3.0.x`, uninstall `3.0.x` once, and install `4.0.0`. Every
> future release signed with `95d5da2a…` installs in place.

What changed in 4.0.0 (versionCode 26):

- **5 prescription pad templates** (`classic`, `bilingual-badge`, `clean-split`,
  `modern-banner`, `clinical-table`), selectable per doctor profile for both
  preview and A4 print / PDF output (`src/components/PrescriptionPad.tsx`,
  `src/lib/rx-pdf.ts`).
- **Personal chamber mode & bilingual descriptions**: `practice_mode`
  (`clinic` | `personal`) plus `doctor_description_en` and
  `doctor_description_bn` so solo practitioners without third-party clinics can
  customize their own chamber header/description.
- **Generic & manufacturer toggle**: per-profile / prescription option to show or
  hide generic ingredient and pharmaceutical manufacturer lines
  (`show_generic_manufacturer`).
- **23 Bengali & 11 English offline WOFF2 fonts** (`bn_font`, `en_font`), bundled
  locally (`SolaimanLipi`, `Kalpurush`, `Siyam Rupali`, `Tiro Bangla`, `Hind Siliguri`,
  etc.) with live visual preview via `<FontPicker />`.
- **Full-bleed print & restored proprietary layout**: edge-to-edge `0 mm` print/PDF
  bleed on modern layouts + `3 mm` trim on the preserved Niramoy Classic frame, vector
  SVG `<RxSymbol />` (`℞`), and responsive `<ScaledPadFrame />` mobile preview.
- **Permanent keystore & automated CI**: `.github/workflows/android.yml` builds,
  syncs, signs, and verifies every release APK using GitHub Actions secrets
  without storing `.apk` binaries or keystores inside git.

Earlier releases (`3.0.5` and before):

The printed sheet matches on-screen A4 preview geometry (8 mm top/sides, 6 mm
bottom padding, 13 px / 12 px type); duplicating a profile updates only its
label; one active master license key covers every device (`revoke`, `restore`, and
`delete` are separate actions); printing waits for A4 layout attachment; online
sign-in bakes the public config with `<site>/api/config` fallback and uses proper
`refresh_token` grants; clinic artwork uses CORS so PDFs draw logos/watermarks.

The first screen is **Sign in to Rx Pad**. Type the clinic account's username
and password (the same account as the website): this signs in, licenses the
phone and pulls the clinic template and doctor details in one step. Without
internet, open **Set up without internet — use a license key** and paste a key
issued from the website.

Do not install the APK from the release tagged `v4`: that is an older build
(versionCode 4) signed with a different certificate, so Android refuses it as an
update and it cannot verify keys issued today.

## Build from source

Prerequisites: Node.js 24 (`npm`), JDK 17, Android SDK 34 (`ANDROID_HOME`), and the signing keystore.

1. Build the pad bundle. Only the owner-site **root** address is required
   (`…/auth` is accepted and stripped); with it the app fetches the Supabase URL
   and publishable key from `<site>/api/config` on first use. Baking the Supabase
   pair as well is optional and skips that round trip (when building locally with
   `.env` present, `npm run build:offline` runs `tools/require-build-env.ts` and
   bakes all public config automatically):

```bash
VITE_SUPABASE_URL=https://thqwipkpcblhwhaimxcd.supabase.co \
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_... \
VITE_ONLINE_URL=https://ayonroy09-rxpad.royayon01.workers.dev \
  npm run build:offline
```

This writes `dist-offline/` (`index.html`, `assets/`, `medicines.json`,
`directory.json`, `favicon.svg`). The config reads
`offline/main.tsx` directly and generates `dist-offline/index.html` itself; the
`offline/index.html` in the working tree may be a stale build artifact and is
deliberately not used.

2. Copy it into the shell and sync Capacitor (`cap sync` is required so
   `capacitor-cordova-android-plugins/cordova.variables.gradle` exists for Gradle):

```bash
rm -rf android-shell/www/* && cp -r dist-offline/* android-shell/www/
cd android-shell && npx cap sync android
```

3. Build a signed APK. Gradle reads `RXPAD_KEYSTORE`, `RXPAD_KEYSTORE_PASSWORD`,
   `RXPAD_KEY_ALIAS`, and `RXPAD_KEY_PASSWORD` from the environment, so keys
   never sit in the repository:

```bash
export RXPAD_KEYSTORE=/absolute/path/to/rxpad-release.jks
export RXPAD_KEYSTORE_PASSWORD=...
export RXPAD_KEY_ALIAS=rxpad
export RXPAD_KEY_PASSWORD=...
cd android-shell/android && ./gradlew assembleRelease --no-daemon
```

Output: `android-shell/android/app/build/outputs/apk/release/app-release.apk`.

`./gradlew assembleDebug` produces a debug-named APK that is signed with the
same key (`build.gradle` applies `signingConfigs.rxpad` to both build types).

4. Bump `versionCode` and `versionName` before every release in
   `android-shell/android/app/build.gradle` — Android only installs an update
   with a higher `versionCode`.

## Verify a build before publishing

```bash
SDK="$ANDROID_HOME/build-tools/36.0.0"   # or installed build-tools version
"$SDK/aapt" dump badging app-release.apk | head -2
"$SDK/apksigner" verify --print-certs app-release.apk | grep SHA-256
```

Real output for the `4.0.0` build:

```
package: name='com.rxpad.offline' versionCode='26' versionName='4.0.0' ...
Signer #1 certificate SHA-256 digest: 95d5da2a7721b2b33dff375bd5fb85bbbdbee0860b68e5367fdc10ea32517b36
```

If that digest is not `95d5da2a…`, the build is signed with the wrong key and
will not install over an existing `4.0.0+` copy.

## Publish

Automated builds run in [`.github/workflows/android.yml`](../.github/workflows/android.yml)
using GitHub Actions secrets (`RXPAD_KEYSTORE_BASE64`,
`RXPAD_KEYSTORE_PASSWORD`, `RXPAD_KEY_ALIAS`, `RXPAD_KEY_PASSWORD`). Never commit
binary `.apk` files to git — attach the verified APK directly to the GitHub
Release:

```bash
gh release create v4.0.0 rxpad-v4.0.0-release.apk \
  --latest --title "Rx Pad v4.0.0" --notes "..."
```

A note on the signing environment: `~/keystore/keystore.env` assigns the
variables without `export`, so source it with `set -a` in the same shell that
runs Gradle, or `storeFile` resolves to an empty path and the build fails with
`path may not be null or empty string`:

```bash
set -a; . ~/keystore/keystore.env; set +a
```

Keep one release per version, and mark anything you do not want people to
install as a **pre-release** so GitHub's *Latest* badge does not point at it.

## What is inside

- IndexedDB (Dexie) storage for prescriptions, patients and visits
  (`offline/db.ts`), plus the bundled catalogue and directory loaded on first run.
- Printing through `RxNative.printHtml` (A4 HTML in an offscreen WebView);
  PDF export in-page via `src/lib/rx-pdf.ts`, handed to
  `RxNative.savePdfBase64` because Android printing can fail silently.
- Backup and restore: plain `.json`, or `.rxbak` (AES-GCM) when a passphrase is
  set — `src/lib/backup-crypto.ts`, format `RXBAK1|salt|iv|ct`.

Licensing is covered in [LICENSES.md](LICENSES.md) and the shell's native
plumbing in [ARCHITECTURE.md](ARCHITECTURE.md).
