# The Android app

`android-shell/` is a Capacitor 6 shell around the offline pad. The pad itself
is `offline/` (built by `vite.offline.config.ts` into `dist-offline/`), so the
phone app never needs a network for its core job.

| Item | Value |
| --- | --- |
| App ID | `com.rxpad.offline` |
| Version | versionName `3.0.5`, versionCode `25` (built and published 2026-11-29 as tag `v3.0.5`) |
| File | `releases/rxpad-v3.0.5-release.apk` (5,877,356 B) |
| SHA-256 | `f19c5929ce956f04107c5442b8a3651845f247ed762e2b3f6aef1a73e43e2b61` |
| Signing cert SHA-256 | `69e2d61d0cb924c59c96c963441b0781eee9cc00893bf6e5acc666410fe294e4` |
| Min Android | 5.1 (API 22) |

## Install

On the phone, open
<https://github.com/ayonroy09/rxpad/releases> (sign in to GitHub — the
repository is private), download the newest `rxpad-v*-release.apk`, and open it.
The newest one is `v3.0.5`. Allow "install unknown
apps" for the browser when Android asks.

What changed in 3.0.5 (versionCode 25): the printed sheet now uses the same
margins and type sizes as the on-screen preview. Both were smaller in print —
a 2 mm inset and 14.5 px / 13 px type against the preview's 8 mm and 13 px /
12 px — so an approved prescription came off the printer looking tighter than
the page the doctor checked. The same rules drive the in-app PDF and the Windows
build. Duplicating a doctor profile also stops renaming the doctor: " (copy)"
lands in the profile label only, never in the name the pad prints. 3.0.4
(versionCode 24): an active master license key covers every device,
and revoke, restore and delete are separate actions.

What changed in 3.0.3 (versionCode 23): printing works again on the phone — the
print page is now attached and laid out at A4 before Android's print service reads
it, which is what a print job needs; a detached page printed blank. Online mode is
repaired: the publishable key is baked into the app (no longer only fetched from
the website at run time), a settings fetch that failed at cold start is retried
instead of disabling sign-in until the next restart, a rotated key is fetched
again instead of failing the login, and session refresh uses the correct
`refresh_token` grant so an owner is no longer signed out after about an hour.
The clinic artwork is served with CORS (`public/_headers`, shipped with the next
website deploy) so it can be drawn into the PDF instead of coming out blank.
What changed in 3.0.2 (versionCode 22): the clinic logo and watermark come from
the website, a doctor's own uploaded artwork still wins, and a saved URL that can
no longer load — an expired signed link from the retired project, or a storage
path that lost its per-user folder — is replaced with the server copy instead of
leaving a broken image on the pad, the printed sheet or the PDF. The bundled
artwork is the last resort when a device has no network. The app also knows its
website address even when the build was given none.
What changed in 3.0.1 (versionCode 21): the clinic admin lives inside the app —
a real **Back** button, issue/revoke/restore license keys, manage logins and
answer password resets; prescriptions print as real A4 PDFs instead of a raster
snapshot.
What changed in 2.13 (versionCode 19): opening **Forgot your password?** now
replaces the owner sign-in form instead of stacking a second username field
under it, so the unlock screen never shows two identical login boxes.
2.12 (versionCode 18): a revoked license locks the phone at
its next connection (app start, *Check license status*, or *Pull my data*),
instead of only when the key expires; the activation screen has **Forgot your
password?**, which sends a reset request the owner answers on the website; a key
the app asks for is now recorded on the server, so it can be revoked at all.
2.11 (versionCode 17): toast colours are pinned and a focused field no longer
scrolls under the sticky header. 2.10 (versionCode 16): applying a clinic from the bundled
directory writes English only, plus Bangla when every word of the name is a
known facility or place word ("Upazila Health Complex" -> "উপজেলা হেলথ
কমপ্লেক্স"). Machine transliteration is gone: it turned "Niramoy General
Hospital" into "নিরামোয গেনেরাল হাসপাতাল", so an unknown name now leaves your
Bangla exactly as you typed it and says so. The prescription editor also no
longer blanks on devices without `crypto.randomUUID` (WebView below 92).

The first screen is **Sign in to Rx Pad**. Type the clinic account's username
and password (the same account as the website): this signs in, licenses the
phone and pulls the clinic template and doctor details in one step. Without
internet, open **Set up without internet — use a license key** and paste a key
issued from the website.

Do not install the APK from the release tagged `v4`: that is an older build
(versionCode 4) signed with a different certificate, so Android refuses it as an
update and it cannot verify keys issued today.

## Build from source

Prerequisites: JDK 17, Android SDK 34 (`ANDROID_HOME`), Bun, and the keystore.

1. Build the pad bundle. Only the owner-site **root** address is required
   (`…/auth` is accepted and stripped); with it the app fetches the Supabase URL
   and publishable key from `<site>/api/config` on first use. Baking the Supabase
   pair as well is optional and skips that round trip.

```bash
VITE_SUPABASE_URL=https://thqwipkpcblhwhaimxcd.supabase.co \
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_... \
VITE_ONLINE_URL=https://ayonroy09-rxpad.royayon01.workers.dev \
  bunx vite build --config vite.offline.config.ts
```

This writes `dist-offline/` (4.5 MB: `index.html`, `assets/`, `medicines.json`,
`directory.json`). Real output ends with `✓ built in 943ms`. Before copying it
into the shell, check the settings really landed in the bundle — this catches
the "form renders but sign-in is not configured" build:

```bash
grep -c ayonroy09-rxpad.royayon01.workers.dev dist-offline/assets/main-*.js   # expected: 1
``` The config reads
`offline/main.tsx` directly and generates `dist-offline/index.html` itself; the
`offline/index.html` in the working tree may be a stale build artifact and is
deliberately not used.

2. Copy it into the shell and sync Capacitor:

```bash
rm -rf android-shell/www/* && cp -r dist-offline/* android-shell/www/
cd android-shell && npx cap copy android
```

3. Build a signed APK. Gradle reads the keystore from the environment, so the
   key never sits in the repository:

```bash
export RXPAD_KEYSTORE=/absolute/path/to/rxpad-release.jks
export RXPAD_KEYSTORE_PASSWORD=...
cd android-shell/android && ./gradlew assembleRelease
```

Output: `android-shell/android/app/build/outputs/apk/release/app-release.apk`.

`./gradlew assembleDebug` produces a debug-named APK that is signed with the
same key (`build.gradle` applies `signingConfigs.rxpad` to both build types).

4. Bump `versionCode` before every release in
   `android-shell/android/app/build.gradle` — Android only installs an update
   with a higher number.

## Verify a build before publishing

```bash
SDK=$ANDROID_HOME/build-tools/34.0.0
$SDK/aapt dump badging app-release.apk | head -1
$SDK/apksigner verify --print-certs app-release.apk | grep SHA-256
```

Real output for the published 2.13 build:

```
package: name='com.rxpad.offline' versionCode='19' versionName='2.13' ...
Signer #1 certificate SHA-256 digest: 69e2d61d0cb924c59c96c963441b0781eee9cc00893bf6e5acc666410fe294e4
```

If that digest is not `69e2d61d…`, the build is signed with the wrong key and
will not install over an existing copy.

## Publish

```bash
cp app-release.apk ../../../releases/rxpad-v2.13-release.apk
git add releases/rxpad-v2.13-release.apk && git commit -m "APK v2.13"
git push
gh release create v2.13 releases/rxpad-v2.13-release.apk \
  --title "Rx Pad 2.13" --notes "versionCode 19 — reset form replaces sign-in, one username field"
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
