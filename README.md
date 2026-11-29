# Rx Pad (RxBN)

A private, personal prescription pad for doctors, in three pieces that share
one codebase:

- **Website** (`src/`) — TanStack Start + Supabase. Sign in, write prescriptions,
  keep history, run the clinic and doctor directories, issue license keys and
  accounts. Settings keeps one profile per doctor/clinic (copy or blank), and
  applying a directory doctor fills both the English and the Bangla fields.
  Live at <https://ayonroy09-rxpad.royayon01.workers.dev>.
- **Android app** (`offline/` + `android-shell/`) — Capacitor 6 shell around the
  same pad, works with no network. One sign-in with a clinic account licenses
  the phone and pulls your clinic template; a license key is the offline
  fallback, and one active master key covers every device. Settings searches the
  bundled 3,004-row clinic and hospital directory and fills the English fields,
  plus Bangla when the directory genuinely knows the name — never machine
  transliteration.
- **Windows app** (`windows-shell/`) — Tauri 2 shell around the same offline app
  for Windows 10/11: a per-user installer and a portable zip, same licence,
  same data, printing and PDFs included. Built by CI, never by hand.
  See [docs/WINDOWS.md](docs/WINDOWS.md).

All of it is meant to be run and hosted by its owner: your own Supabase project,
your own Cloudflare Worker, your own signed APK and Windows build.

## Where things stand

| Surface | Version | State |
| --- | --- | --- |
| Website (`src/`, Cloudflare Worker) | built from `master` | Live at <https://ayonroy09-rxpad.royayon01.workers.dev>; the served stylesheet carries the pad's print geometry (`padding:8mm 8mm 6mm`, 13 px / 12 px), so paper matches the preview |
| Android app | `3.0.5`, versionCode 25 | [`v3.0.5`](https://github.com/ayonroy09/rxpad/releases/tag/v3.0.5), published 2026-11-29, signed with the permanent key so it installs over 3.0.4 |
| Windows app | `3.0.5` | [`windows-v3.0.5`](https://github.com/ayonroy09/rxpad/releases/tag/windows-v3.0.5), published 2026-11-29 by the `windows-build` workflow on a Windows runner from the same commit as the APK |
| Supabase (owner project) | — | Schema lives in [`supabase/migrations/`](supabase/migrations); profile templates, the 8,170-row facility/doctor directory, license keys and clinic accounts. Data repairs are applied by hand and recorded in [docs/HANDOFF.md](docs/HANDOFF.md) |

## Download

| Platform | Get it |
| --- | --- |
| **Android** (phone) | [![Download the Android APK](https://img.shields.io/badge/%E2%AC%87%20Download%20APK%20for%20Android-2E7D32?style=for-the-badge&logo=android&logoColor=white)](https://github.com/ayonroy09/rxpad/releases/tag/v3.0.5) |
| **Windows** installer (`.exe`) | [![Download the Windows installer](https://img.shields.io/badge/%E2%AC%87%20Download%20EXE%20for%20Windows-1565C0?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/ayonroy09/rxpad/releases/tag/windows-v3.0.5) |
| **Windows** portable (no install) | [![Download the Windows portable build](https://img.shields.io/badge/%E2%AC%87%20Download%20Portable%20for%20Windows-1565C0?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/ayonroy09/rxpad/releases/tag/windows-v3.0.5) |

Both platforms are on <https://github.com/ayonroy09/rxpad/releases>. Current
files: the APK `rxpad-v3.0.5-release.apk` in the
[`v3.0.5` release](https://github.com/ayonroy09/rxpad/releases/tag/v3.0.5),
and the Windows installer `RxPad-Setup-3.0.5.exe` with the portable build
`RxPad-Portable-3.0.5.zip` in the
[`windows-v3.0.5` release](https://github.com/ayonroy09/rxpad/releases/tag/windows-v3.0.5)
(both produced by the `windows-build` workflow).

Android and Windows live in **separate releases**: Android under `v3.x` tags,
Windows under `windows-v3.x` tags — <https://github.com/ayonroy09/rxpad/releases>.
The portable zip needs no installer; keep its folder on a local disk or USB stick.

> **Personal project.** This is the owner's private, non-commercial software,
> licensed under a personal proprietary license — see
> [LICENSE](LICENSE). It is not for sale, distribution or commercial use of
> any kind.

## Documentation

Everything is documented in the [`docs/`](docs/) folder — start with
[docs/HANDOFF.md](docs/HANDOFF.md) if you are new:

| File | What it covers |
| --- | --- |
| [docs/HANDOFF.md](docs/HANDOFF.md) | Takeover guide: system map, secrets map, every workflow, troubleshooting index |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | The three apps and how they talk to each other |
| [docs/WEBSITE.md](docs/WEBSITE.md) | Running the website locally, admin pages |
| [docs/DEPLOY-CLOUDFLARE.md](docs/DEPLOY-CLOUDFLARE.md) | Putting the website on the internet for free |
| [docs/SUPABASE.md](docs/SUPABASE.md) | The database: project, tables, roles, variables |
| [docs/APK.md](docs/APK.md) | Installing, building and publishing the Android app |
| [docs/WINDOWS.md](docs/WINDOWS.md) | The Windows app: installer, portable zip, build, bridge and printing |
| [docs/LICENSES.md](docs/LICENSES.md) | Accounts and offline activation keys |
| [docs/SYNC.md](docs/SYNC.md) | How prescriptions and patients sync between phone and website |
| [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) | When something broke: real failures and fixes |
| [docs/README.md](docs/README.md) | How the docs set is organized |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Ship checklist — what to update in GitHub, Cloudflare, Supabase and these docs after every change |

## Download the Android app

| Release | APK | Notes |
| --- | --- | --- |
| [v3.0.5](https://github.com/ayonroy09/rxpad/releases/tag/v3.0.5) | `rxpad-v3.0.5-release.apk` | versionCode 25 — the printed sheet now uses the preview's own margins and type (8 mm sides/top, 6 mm bottom, 13 px / 12 px) instead of a 2 mm inset and 14.5 px / 13 px; duplicating a doctor profile writes "(copy)" to the profile label only, never to the doctor's name that the pad prints |
| [v3.0.4](https://github.com/ayonroy09/rxpad/releases/tag/v3.0.4) | `rxpad-v3.0.4-release.apk` | versionCode 24 — one active master key covers every device, so revoking an old key no longer locks the phone; revoke, restore and delete are separate actions |
| [v3.0.3](https://github.com/ayonroy09/rxpad/releases/tag/v3.0.3) | `rxpad-v3.0.3-release.apk` | versionCode 23 — printing fixed (the print page is laid out at A4 before Android prints it), online mode fixed: the publishable key ships in the app, a failed settings fetch is retried, a rotated key is re-fetched, and sessions refresh with the `refresh_token` grant |
| [v3.0.2](https://github.com/ayonroy09/rxpad/releases/tag/v3.0.2) | `rxpad-v3.0.2-release.apk` | versionCode 22 — the clinic logo and watermark are pulled from the website, a doctor's own upload still wins, and a dead saved URL (expired signed link, path without the per-user folder) is replaced instead of showing a broken image; `v2/`-era traces gone |
| [v3.0.1](https://github.com/ayonroy09/rxpad/releases/tag/v3.0.1) | `rxpad-v3.0.1-release.apk` | versionCode 21 — clinic admin inside the app (keys, logins, password requests, with Back), Windows menu bar and real A4 PDFs |
| [v2.14](https://github.com/ayonroy09/rxpad/releases/tag/v2.14) | `rxpad-v2.14-release.apk` | versionCode 20 — reads the Supabase settings from the website at runtime, so a key rotation never needs a new APK |
| [v2.13](https://github.com/ayonroy09/rxpad/releases/tag/v2.13) | `rxpad-v2.13-release.apk` | versionCode 19 — one username field on the unlock screen: the reset form replaces sign-in while open |
| [v2.12](https://github.com/ayonroy09/rxpad/releases/tag/v2.12) | `rxpad-v2.12-release.apk` | versionCode 18 — revoked licences lock the phone when online, forgot-password request |
| [v2.11](https://github.com/ayonroy09/rxpad/releases/tag/v2.11) | `rxpad-v2.11-release.apk` | versionCode 17 — toast colours and focus scrolling fixed on top of 2.10 |
| [v2.10](https://github.com/ayonroy09/rxpad/releases/tag/v2.10) | `rxpad-v2.10-release.apk` | versionCode 16 — Bangla filled only from the directory, no machine translation |
| [v2.9](https://github.com/ayonroy09/rxpad/releases/tag/v2.9) | `rxpad-v2.9-release.apk` | versionCode 15 — first clinic directory picker |
| [v2.8](https://github.com/ayonroy09/rxpad/releases/tag/v2.8) | `rxpad-v2.8-release.apk` | Previous. versionCode 14 — sign-in licences the phone, clinic template syncs |
| [v2.7](https://github.com/ayonroy09/rxpad/releases/tag/v2.7) | `rxpad-v2.7-release.apk` | versionCode 13 |
| v2.6 and older | `releases/` in the repo | Previous builds |

The repository is private, so the Releases page and APK download need your
GitHub sign-in. The same file is committed at
`releases/rxpad-v3.0.5-release.apk` — SHA-256
`f19c5929ce956f04107c5442b8a3651845f247ed762e2b3f6aef1a73e43e2b61`.
Every release must be signed with the same key (SHA-256
`69e2d61d…fe294e4`) so updates install over the old version.

Installation and signing: [docs/APK.md](docs/APK.md).

## Download the Windows app

Windows builds live in their own `windows-` releases, each with two files: an
installer for this PC (`RxPad-Setup-<version>.exe`, installs per user, no admin
rights needed) and a portable folder (`RxPad-Portable-<version>.zip`, unpack and
run, no install). Only a Windows runner produces them — the `windows-build`
workflow.

| Release | Published | Installer | Portable | What changed |
| --- | --- | --- | --- | --- |
| [windows-v3.0.5](https://github.com/ayonroy09/rxpad/releases/tag/windows-v3.0.5) | 2026-11-29 | `RxPad-Setup-3.0.5.exe` (287.5 MiB) | `RxPad-Portable-3.0.5.zip` (3.4 MiB) | Same print and profile-label fix as Android 3.0.5: the printed sheet keeps the preview's margins and type, and "(copy)" never reaches the doctor's name |
| [windows-v3.0.4](https://github.com/ayonroy09/rxpad/releases/tag/windows-v3.0.4) | 2026-11-28 | `RxPad-Setup-3.0.4.exe` (287.5 MiB) | `RxPad-Portable-3.0.4.zip` (3.4 MiB) | Same licensing fix as Android 3.0.4: a master key covers every device, and keys can be revoked, restored or deleted |
| [windows-v3.0.3](https://github.com/ayonroy09/rxpad/releases/tag/windows-v3.0.3) | 2026-11-28 | `RxPad-Setup-3.0.3.exe` (287.4 MiB) | `RxPad-Portable-3.0.3.zip` (3.3 MiB) | File › New prescription and Print… now reach the app (menu ids shared with `offline/menu-actions.ts`), the site address and key are baked in at build time so online sign-in does not wait on a settings fetch, and a manual run publishes the release itself |
| [windows-v3.0.2](https://github.com/ayonroy09/rxpad/releases/tag/windows-v3.0.2) | 2026-11-28 | `RxPad-Setup-3.0.2.exe` (287.4 MiB) | `RxPad-Portable-3.0.2.zip` (3.3 MiB) | Clinic logo and watermark load from the website; the shell's content policy no longer blocks remote images |
| [windows-v3.0.1](https://github.com/ayonroy09/rxpad/releases/tag/windows-v3.0.1) | 2026-11-28 | `RxPad-Setup-3.0.1.exe` (287.2 MiB) | `RxPad-Portable-3.0.1.zip` (3.1 MiB) | Clinic admin inside the app with a real Back button, native Windows menu bar, native save dialog, real A4 PDF through WebView2 |
| [windows-v2.14](https://github.com/ayonroy09/rxpad/releases/tag/windows-v2.14) | 2026-11-28 | `RxPad-Setup-2.14.0.exe` (287.1 MiB) | `RxPad-Portable-2.14.0.zip` (3 MiB) | First Windows build: Tauri shell, one `RxNative` bridge, owner-site address baked in at build time |

The installer carries the offline WebView2 runtime (about 287 MiB); the portable
zip is small because it uses the WebView2 already on the PC. Every build is
versioned together with the Android app, and each `windows-v*` release is
published by the workflow — no manual upload. Build notes and bridge details:
[docs/WINDOWS.md](docs/WINDOWS.md).

## Requirements

- [Bun](https://bun.sh) 1.4+
- Node 20+ for tooling (`npx wrangler`, `npx cap`)
- Android build only: JDK 17, Android SDK 34

## First run in five minutes

```bash
bun install
cp .env.example .env    # fill VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY
bun run dev             # website on http://localhost:8080
```

Open the site, sign in with your admin username and password (the login box maps
`admin` to `admin@rx.local`). *Data Centre*, *License keys* and *Logins* only
exist for accounts with the `admin` role.

The offline app:

```bash
bun run build -- --config vite.offline.config.ts   # builds dist-offline/
```

## Configuration

All configuration is environment-based ([.env.example](.env.example)):

| Variable | Used by | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | website build | Supabase project URL (public) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | website build | publishable key (public) |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Worker build | same values, baked into the Worker for SSR |
| `VITE_ONLINE_URL` | offline build / Windows build | owner site root the app talks to (`/api/config`, `/api/license`; a `…/auth` value is stripped) |
| `LICENSE_SIGNING_SEED` | key issuing | Ed25519 seed; never in the repo or the app |
| `RXPAD_KEYSTORE`, `RXPAD_KEYSTORE_PASSWORD` | Android release | signing keystore, build machine only |

Row-level security is the real access control. Never put the service-role key in
the client or in a build.

## Bundled data

- `offline/public/medicines.json` — 18,240 DGDA-registered products (brand,
  generic, strength, form, manufacturer), committed so the app works offline.
  Source notes: [MEDICINE_DATA.md](MEDICINE_DATA.md).
- `offline/public/directory.json` — 3,004 hospitals, clinics and diagnostic
  centres, rebuilt from `data/directory-pack.json` with
  `bun tools/build-directory-bundle.ts` and loaded into IndexedDB on first run.
- The website's shared `provider_directory` table holds the same 3,004
  facilities plus 5,166 doctors — 8,170 rows in total, searchable from Data
  Centre.

## Development

```bash
bun test src                    # main app unit tests
bun test offline/__tests__      # offline pad tests
bunx tsc --noEmit               # type check the whole tree
bun run lint                    # ESLint + Prettier
```

### Windows app (`windows-shell/`)

Tauri 2 (Rust shell + the same offline web app), so the renderer is the offline
build in `dist-offline/`, not a second copy of the UI.

```bash
bun tools/build-windows.ts                # copy dist-offline/ into windows-shell/web/
VITE_ONLINE_URL=https://<your-site> \
  bun tools/build-windows.ts --build      # …and cargo build the Windows bundle
bun test offline/__tests__                # menu ids, shortcuts and the RxNative bridge
```

`--build` is the one step that also needs `VITE_ONLINE_URL`, the address of your
own site; the app reads its Supabase settings from it.

The `.exe` installer is only trustworthy when a Windows runner produces it:
push to `master` (paths under `offline/`, `windows-shell/`, `src/`) or run
`gh workflow run windows-build` by hand — a manual run publishes
`windows-v<version>` itself, with the public Supabase URL and publishable key
read from `<site>/api/config` at build time. Router, menu, capabilities and the
`window.RxNative` bridge are documented in [docs/WINDOWS.md](docs/WINDOWS.md).

See [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## Credits

Data and services this project builds on:

- **Medicine catalogue** — Bangladesh Directorate General of Drug Administration
  (DGDA) registered-drugs list (18,240 products bundled offline) and
  [MedEx](https://medex.com.bd) (live medicine details in the shared catalogue).
- **Doctor directory** — [Doctor Bangladesh](https://doctorbangladesh.com)
  (public doctor listings: name, degrees, specialty, hospital, chamber; 5,166
  doctors in the shared directory).
- **Clinic & hospital directory** — the owner's compiled list of 3,004
  facilities; online clinic lookup uses [OpenStreetMap](https://www.openstreetmap.org)
  via Nominatim (© OpenStreetMap contributors, ODbL).
- **Platform** — [Supabase](https://supabase.com) (database + auth),
  [Cloudflare Workers](https://workers.cloudflare.com) (hosting),
  [GitHub](https://github.com) (releases and source).
- **Open-source libraries** — React, TypeScript, TanStack Start/Router, Vite,
  Tailwind CSS, shadcn/ui, Capacitor, html2canvas-pro, jsPDF, Drizzle and the
  packages in `bun.lock` (each under its own license).

## Licence

Proprietary — personal, non-commercial use by the owner only. See
[LICENSE](LICENSE).
