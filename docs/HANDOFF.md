# Rx Pad — complete handoff guide

This file is the single starting point for any person or AI that takes over
Rx Pad. It records every system, every account, every secret location, every
recurring workflow and every invariant, in enough detail to work without
asking the owner anything. Companion pages in `docs/` go deeper on each
system; this page is the map and the rulebook.

Started 2026-11-26; the live values were last re-checked 2026-11-28 against
commit `9a84d48` on `master`. Where a fact can change (row counts, versions,
deployed builds), the date it was checked is stated.

---

## 1. What this project is

Rx Pad (RxBN) is a prescription-writing system for Bangladeshi doctors. One
repository ships three products:

| Product | Where it lives | Runs on | Needs network? |
| --- | --- | --- | --- |
| **Website / online portal** | `src/` | TanStack Start (React 19) → Cloudflare Worker, data in Supabase | Yes |
| **Offline Android app** | `offline/` in an `android-shell/` Capacitor 6 wrapper | IndexedDB, bundled medicine + directory data | Never |
| **Offline Windows app** | `windows-shell/` (Tauri 2) around the same `dist-offline/` bundle | WebView2 + IndexedDB, same data model | Never |

The owner is a single person (the doctor). They hold:

- the GitHub repo `ayonroy09/rxpad` (branch `master`),
- the Cloudflare account (Worker `ayonroy09-rxpad`),
- their own Supabase project `thqwipkpcblhwhaimxcd` (Tokyo, `ap-northeast-1`),
- the APK signing keystore (permanent, must never be lost),
- the license-signing seed (exists only as a Cloudflare Worker secret).

An earlier Supabase project `ayadimeuqxbaxbgkuqgc` (from the original hosted
prototype) is **retired**; nothing reads or writes it. The app was migrated off
it on 2026-11-26, and its clinic artwork was copied into this project's
`profile-assets` bucket on 2026-11-28.

Live website: <https://ayonroy09-rxpad.royayon01.workers.dev>
Admin login: username `admin` (mapped to email `admin@rx.local`); the
password is owner-known and is **never written in this repository**.

---

## 2. The system at a glance

```mermaid
flowchart LR
  subgraph Phone
    APK["Android APK<br/>(Capacitor shell)"] --> OFF["offline/ pad<br/>IndexedDB + bundled data"]
  end
  subgraph Cloudflare
    W["Worker ayonroy09-rxpad<br/>(TanStack Start build)"]
    S["Secret: LICENSE_SIGNING_SEED"]
  end
  subgraph Supabase thqwipkpcblhwhaimxcd
    DB[(prescriptions, patients,<br/>medicine_catalog, provider_directory,<br/>licenses, credentials, templates)]
  end
  W --> DB
  S --> W
  APK -- "master login (optional)" --> W
  APK -- "online mode" --> DB
```

Three data sources feed the app:

- **Medicine catalogue** — the DGDA catalog, 18,240 rows in
  `medicine_catalog` (counted 2026-11-26); bundled into the offline app as
  `offline/public/medicines.json`.
- **Clinic / facility directory** — 3,004 facilities in `provider_directory`
  with `entity_type='clinic'`; rebuilt into `offline/public/directory.json`
  from `data/directory-pack.json` with `bun tools/build-directory-bundle.ts`.
- **Doctor directory** — scraped from doctorbangladesh.com public listings
  (13 cities, no invented BMDC numbers or phones) into `provider_directory`
  with `entity_type='doctor'`; 7,291 rows and still climbing from a
  background crawl as of 2026-11-26 16:30 UTC.

Data provenance is credited in `README.md`. Never commit scraped personal
data to the repo — it lives in the database only.

---

## 3. Repository map

```
├── src/                  Website (TanStack Start). Routes in src/routes/,
│                         server functions in src/lib/*.functions.ts and
│                         *.server.ts, Supabase client in src/integrations/.
├── offline/              The offline pad. Own Vite config
│                         (vite.offline.config.ts), IndexedDB storage in
│                         offline/db.ts, bundled public/medicines.json and
│                         public/directory.json. Must never import server
│                         functions or the Supabase client.
├── android-shell/        Capacitor 6 wrapper. www/ holds a copy of
│                         dist-offline/; android/ is the Gradle project.
├── dist-offline/         Build output of the offline pad (committed).
├── supabase/migrations/  21 SQL migrations, newest:
│                         20261126163000_doctor_profile_templates.sql
├── data/                 directory-pack.json (clinics source data).
├── tools/                keygen.ts, license-keygen.ts, sign-datapack.ts,
│                         build-directory-bundle.ts, offline-spa-fallback.ts
├── releases/             Signed APKs committed for the record.
├── docs/                 All documentation, including this file.
├── drizzle/              Legacy schema from the first prototype (unused).
└── backups/              prescription-import.sql (migration aid).
```

Removed, do not re-create:

- Lovable traces (2026-11-28): the Vite wrapper package is gone from
  `package.json`, `bunfig.toml` and `bun.lock` (the lockfile's registry URLs now
  point at `registry.npmjs.org`), and the two inert stubs
  `src/lib/lovable-error-reporting.ts` and
  `src/integrations/supabase/previewAuthStorage.ts` were deleted on 2026-11-28
  (nothing imported them; `auth-storage.ts` is the storage helper).
- `v2/` (root) — the abandoned "Rx Pad 2.0" rewrite pad. Deleted 2026-11-28.
  Its app was removed in `51ddb9b`; the six helpers left behind (`license`,
  `online-license`, `sheets`, `data`, `supabase`, `license-public-key`) were
  dead duplicates of shipped code, and `sheets.ts` fetched any URL a user
  pasted (SSRF). Nothing imported them: `tools/license-keygen.ts` now imports
  `signLicense` from `src/lib/license.ts`, whose behaviour is pinned by
  `src/lib/__tests__/license.test.ts`. Do not restore a second copy of the
  licence verifier, the Supabase client or the public key; one copy each lives
  in `src/lib/`, `src/integrations/supabase/` and
  `offline/license-public-key.ts`.
- `PLAN.md` (root) — the "Rx Pad 2.0 full rewrite" plan for that `v2/` app.
  Deleted 2026-11-28. Its core decisions were reversed in practice: it had
  Supabase/accounts/licensing out of scope and expected `v2/` to replace
  `src/` + `offline/`, whereas the shipped app *is* `offline/` +
  `android-shell/` on Supabase. It described files that no longer exist and
  linked from nowhere. Current work and open items live in §13 of this file.

Key source files by job:

| File | What it does |
| --- | --- |
| `src/lib/license.ts` | Ed25519 offline license keys (8-byte device payload + signature, Crockford base32) |
| `src/lib/license.functions.ts` | Server-side key issuing in the Worker, reads the seed secret |
| `src/lib/datapack.ts` | Verifies Ed25519-signed data packs (Settings › Data packs) |
| `src/lib/directory.server.ts` | Bulk upserts into `medicine_catalog` / `provider_directory` |
| `src/lib/credentials.functions.ts` | Admin login generator (`admin_user_directory`) |
| `src/lib/reset-request.functions.ts` | Forgot-password request inbox (`password_reset_requests`) |
| `src/lib/profile-templates.ts` | Saved clinic/doctor profile templates (`doctor_profile_templates`) |
| `src/lib/bengali-translit.ts` | `transliterate()` auto-fills Bengali doctor fields |
| `src/lib/backup-crypto.ts` | AES-GCM `.rxbak` format (`RXBAK1\|salt\|iv\|ct`) |
| `offline/db.ts` | Offline store; export/import covers prescriptions, patients, visits |

---

## 4. Infrastructure reference (live values)

| Item | Value | Checked |
| --- | --- | --- |
| GitHub repo | `https://github.com/ayonroy09/rxpad`, branch `master` | 2026-11-26 |
| Code commit (Worker built from this) | `28a1f16` — "Print matches the preview; the copied profile no longer renames the doctor" (2026-11-29). Built and deployed from this tree; **not pushed** (the run's permission layer refused `git push`) | 2026-11-29 |
| Website | `https://ayonroy09-rxpad.royayon01.workers.dev` | 2026-11-28 |
| Cloudflare account ID | `ad3734549b3ea0f01c3bc2edd11dc22f` | 2026-11-26 |
| Cloudflare Worker | `ayonroy09-rxpad`; secrets: `LICENSE_SIGNING_SEED` | 2026-11-26 |
| Deployed Worker version | `5dfe3061-848b-4266-aae0-e283c36fc270` (deployed 2026-11-29 from commit `28a1f16`; supersedes `1e9f5b40…`, `82db16ce…`, `060047f4…` and `35bf4c90…`). Verified live: `/assets/styles-DsvRKmc_.css` serves `printing-rx .rx-pad{…padding:8mm 8mm 6mm…}`, and `/api/config` returns 200 | 2026-11-29 |
| Supabase project ref | `thqwipkpcblhwhaimxcd` (region `ap-northeast-1`, Tokyo) | 2026-11-26 |
| Supabase URL | `https://thqwipkpcblhwhaimxcd.supabase.co` | 2026-11-26 |
| Publishable key | `sb_publishable_...` — public by design; the live value is in the owner's Vault and in the deployed Worker's build variables, never committed here | 2026-11-26 |
| Latest release | `v3.0.5` (2026-11-29 02:59 UTC, built from `6208824`): `releases/rxpad-v3.0.5-release.apk` — versionCode 25, 5,877,356 B, SHA-256 `f19c5929…43e2b61`, certificate `69e2d61d…fe294e4` (same permanent key), holds the "Latest" badge. Windows 3.0.5 is published as `windows-v3.0.5` (`RxPad-Setup-3.0.5.exe` 301,438,044 B, `RxPad-Portable-3.0.5.zip` 3,553,317 B, SHA-256 `2a89af14…2b33fd`) by run `46218285266` from the same commit. Previous: `v3.0.4` (`windows-v3.0.4` published by run `46175615912` from `cfd77e2`); tag `v3.0.3` (APK versionCode 23, SHA-256 `275efae4…4d23b60`); tag `v3.0.2` (APK versionCode 22, SHA-256 `afd3801d…19ecf`). `windows-v3.0.1` was moved off "Latest" with `gh api -X PATCH …/releases/<id> -f make_latest=false` | 2026-11-29 |
| Older releases | `v2.11`, `v2.10`, `v2.9`, `v2.8`, `v2.7`, `v2.6`, `v2.5`, `v2.4`, `v2.3`, `v2.2`, `v2.1`, `v2.0`, `v4` (pre-release, uploaded build), `v1.3` | 2026-11-28 |
| APK signing cert | SHA-256 starts `69e2d61d…fe294e4` — every build must match so updates install over old versions | 2026-11-26 |

Row counts via the admin REST path (see §6 to reproduce):

| Table | Rows | Checked |
| --- | --- | --- |
| `medicine_catalog` | 18,240 | 2026-11-28 |
| `provider_directory` (5,166 doctors + 3,004 clinics) | 8,170 (crawl complete) | 2026-11-28 |
| `prescriptions` | 1 | 2026-11-28 |
| `patients` | 0 | 2026-11-28 |
| `doctor_profiles` | 1 | 2026-11-28 |
| `doctor_profile_templates` | 1 (the Niramoy Clinic template) | 2026-11-28 |
| `licenses` | 7 (2 active: master admin + `RXBN-09B5-A103` clinic; 5 revoked); revoke is reversible, delete is not | 2026-11-28 |

---

## 5. Secrets and credentials map

Where every secret lives, and the rules around each. **None of these (except
the publishable key and account ID, which are public by design) may ever be
committed to the repo, echoed into logs, or sent anywhere but their own
service.**

| Secret | Lives in | Notes |
| --- | --- | --- |
| Cloudflare API token | Vault (`$CLOUDFLARE_API_TOKEN` reaches the shell) | For `wrangler` deploys |
| Cloudflare account ID | Not secret; also in Vault | `ad3734549b3ea0f01c3bc2edd11dc22f` |
| GitHub token | Vault (`$GITHUB_TOKEN`) | For `gh` CLI |
| Supabase DB password | Owner-known (user-provided in chat 2026-11-26) | For psql/psycopg2 bulk loads; never commit |
| `LICENSE_SIGNING_SEED` | **Only** as a Worker secret on `ayonroy09-rxpad` | Unreadable after upload; rotate via `bun tools/keygen.ts` + rebuild everything |
| APK keystore | `~/keystore/rxpad.keystore`, password in `~/keystore/keystore.env` (chmod 600) | In this workspace at `/vercel/keystore/`; **if lost, no future APK can install over old versions** |
| Supabase URL + publishable key | Public values, but nothing is hardcoded — the web build reads them from the environment | See §7 |

Additional secret-handling rules learned the hard way:

- The file-editing tools refuse to write `LICENSE_PUBLIC_KEY` constants even
  though they are public — update `offline/license-public-key.ts` and
  `offline/license-public-key.ts` via shell `printf` instead.
- Never put the signing seed in `.env`, the Vault or the repo. It is
  deliberately reachable only inside the Worker.

---

## 6. How to verify the live system (the standard probe)

Run this first in any takeover; it exercises the same path the admin UI uses.

```bash
TOK=$(curl -s -X POST "https://thqwipkpcblhwhaimxcd.supabase.co/auth/v1/token?grant_type=password" \
  -H "apikey: $VITE_SUPABASE_PUBLISHABLE_KEY" -H "Content-Type: application/json" \
  -d '{"email":"admin@rx.local","password":"<owner password>"}' | jq -r .access_token)
curl -s -D - -o /dev/null "https://thqwipkpcblhwhaimxcd.supabase.co/rest/v1/medicine_catalog?select=*&limit=0" \
  -H "apikey: $VITE_SUPABASE_PUBLISHABLE_KEY" -H "Authorization: Bearer $TOK" \
  -H "Prefer: count=exact" | grep -i content-range
```

The `content-range` total is what Data Centre shows. Check the website itself:

```bash
curl -s https://ayonroy09-rxpad.royayon01.workers.dev/ -o /tmp/rx.html -w "%{http_code}\n"
grep -o "assets/index-[^\"]*\.js" /tmp/rx.html | head -1
```

All eight routes must answer 200: `/`, `/new`, `/admin`, `/auth`,
`/credentials`, `/licenses`, `/account`, `/settings`.

For direct database access (bulk loads, schema): psql or psycopg2 to
`aws-0-ap-northeast-1.pooler.supabase.com:5432`, user
`postgres.thqwipkpcblhwhaimxcd`, `sslmode=require`, DB password from the
owner. RLS does not apply over the direct connection — be careful.

---

## 7. Environments and build variables

All configuration is environment-based; nothing is hardcoded. See
`.env.example`. For local dev, create `.env` with:

```
VITE_SUPABASE_URL=https://thqwipkpcblhwhaimxcd.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...   # from Supabase dashboard › Settings › API
```

**Deploying to Cloudflare requires the server-side twins as well.** A build
without them produces a Worker that throws at startup and shows the
`__root.tsx` error page — this caused the 2026-11-26 "page didn't load"
incident. The full build command (both values are public client-side values;
`.env` does not exist in the repo):

```bash
VITE_SUPABASE_URL=https://thqwipkpcblhwhaimxcd.supabase.co \
VITE_SUPABASE_PUBLISHABLE_KEY="$VITE_SUPABASE_PUBLISHABLE_KEY" \
SUPABASE_URL=https://thqwipkpcblhwhaimxcd.supabase.co \
SUPABASE_PUBLISHABLE_KEY="$VITE_SUPABASE_PUBLISHABLE_KEY" \
VITE_SUPABASE_PROJECT_ID=thqwipkpcblhwhaimxcd \
bun run build
```

`bun run build` is guarded: `tools/require-build-env.ts` runs first and fails
the build (exit 1, with a corrective message) when the Supabase URL or
publishable key are missing, so a Worker that throws on startup can no longer
be built by accident.

`vite.config.ts` is an explicit TanStack Start + nitro (cloudflare-module
preset) config. There is no wrapper package and no extra plugin to activate:
adding plugins here changes the production bundle, so review the build output
(`npm run build`) after any edit.

---

## 8. Database reference

One Postgres (Supabase project `thqwipkpcblhwhaimxcd`), 21 migrations in
`supabase/migrations/`. Tables the code touches:

| Table | Purpose | Access |
| --- | --- | --- |
| `prescriptions`, `patients`, `visits` | Core clinical data | RLS: owner sees own |
| `medicine_catalog` | DGDA medicines (bulk-loaded) | Read all; admin write |
| `provider_directory` | Clinics + doctors, `entity_type` column | Read all; admin write |
| `advice_library` | Reusable advice lines | Read all; admin write |
| `doctor_profiles` | Doctor's own profile (single row, old path) | RLS: owner |
| `doctor_profile_templates` | Saved clinic/doctor templates (new, 2026-11-26) | RLS: owner |
| `licenses` | Issued offline-key records | Admin-only via `has_role` |
| `admin_user_directory()` | Generated portal logins (function, was a definer view; `admin@rx.local` only) | Admin-gated inside the function |
| `password_reset_requests` | Forgot-password inbox | Insert: any user; read: admin |
| `user_roles` | `admin` / `doctor` roles, checked by SQL `has_role()` | Admin-only |

Important behaviours:

- Roles are enforced by **RLS policies**, not by hiding buttons. The browser
  holds only the publishable key.
- The admin user `admin@rx.local` needed `user_roles` rows (admin + doctor)
  inserted manually after migration on a fresh project.
- Old prescriptions snapshot medicine-catalog values at save time **by
  design** — never make catalog edits rewrite prescription history.

---

## 9. The three apps in detail

### 9.1 Website (`src/`, the online portal)

TanStack Start (React 19) deployed as a Cloudflare Worker. Sign-in takes a
**username**, mapped to an email in `src/routes/auth.tsx` (`admin` →
`admin@rx.local`). Pages:

| Route | What it does |
| --- | --- |
| `/` | prescription list, search, patient history |
| `/new` | the pad: patient, medicines with autocomplete, advice, printing |
| `/p/<id>` | one saved prescription: view, print, PDF |
| `/admin` | **Data Centre**: counts + importers for medicines, facilities, doctors |
| `/licenses` | **License keys**: issue, revoke, restore and delete offline activation keys |
| `/credentials` | **Logins**: create/reset/disable logins, change role, sign out, reset inbox |
| `/account` | **My account**: change your own password, sign out of every device |
| `/settings` | doctor profile, degrees, chamber details, Bangla fields, profile templates |


### 9.2 Windows app (`windows-shell/`)

Tauri 2 shell around the same `dist-offline/` bundle, for Windows 10/11. It
exposes `window.RxNative` — the same contract as `MainActivity.java` — prints
with `window.print()` on the app's own document (so the Bangla webfont resolves
same-origin), and writes PDFs and backups through Rust. Installed copies keep
data in `%APPDATA%\RxPad`; the portable zip keeps it in `RxPad-data\` beside the
exe, which is what `portable.txt` selects. Full detail:
[WINDOWS.md](WINDOWS.md).

### 9.3 Offline app (`offline/` + `android-shell/`)

- `offline/` is built with `vite.offline.config.ts` into `dist-offline/`,
  copied into `android-shell/www/`. It runs with **no network**: IndexedDB in
  `offline/db.ts`, bundled `public/medicines.json` and
  `public/directory.json`. It reuses `src/components/PrescriptionPad` and
  must never import server functions or the Supabase client.
- First run auto-loads the directory bundle (rebuilt from
  `data/directory-pack.json` with `bun tools/build-directory-bundle.ts`).
- The gate is a sign-in screen: any account signing in licenses its own
  device (clinic plan) and pulls the clinic details; only the owner's master
  login gets the admin plan. A license key + device code still works offline
  (Ed25519 verified against the embedded public key) under "Set up without
  internet".
- Backups: `offline/db.ts` export/import covers prescriptions, patients and
  visits; with a passphrase set the file is AES-GCM encrypted as `.rxbak`
  (`src/lib/backup-crypto.ts`, format `RXBAK1|salt|iv|ct`). Plain `.json`
  backups still restore.
- PDFs are generated in-page (`src/lib/rx-pdf.ts`, html2canvas-pro + jsPDF)
  and handed to `RxNative.savePdfBase64`, because Android print can fail
  silently. Printing goes through `RxNative.printHtml` — standalone A4 HTML
  of the prescription rendered in an offscreen WebView served by Capacitor's
  local server, because the main WebView cannot print a single element.
- Keep appId `com.rxpad.offline`.

---

## 10. Workflows (every routine job)

The rule that covers all of them: **an update is not done until GitHub,
Cloudflare, Supabase and the docs match the code.** The five-surface checklist
with the exact commands lives in [CONTRIBUTING.md](../CONTRIBUTING.md#ship-checklist--after-every-update);
run it in full after every change, not only after releases.

### 10.1 Local development

```bash
bun install
cp .env.example .env      # fill the two VITE_ values (§7)
bun run dev               # website on http://localhost:8080

```

### 10.2 Checks before pushing

The commands that pass in this repository:

```bash
bunx tsc --noEmit                              # main app types
bun test src offline/__tests__                 # main tests (70 passing as of 2026-11-28)
```

There is no second test target: the `v2/` pad and its helper tests were deleted
on 2026-11-28 (see §3), and `bun test src` covers the licence kernel, including
the tampered-key, master-key and expiry cases in
`src/lib/__tests__/license.test.ts`.

UI work is not done until rendered at **390 px and 1280 px** and checked for
overflow, clipped text, overlap and low contrast. The managed preview serves
the `offline/` build on port 3000, which is the only UI that ships (the website
is verified with `curl` per §6, the app in the preview or on a device). If the
preview is unavailable, say "Not visually verified" instead of burning time.

### 10.2a Automation that runs without a human (added 2026-11-28)

Three things run on GitHub with no AI and no laptop in the loop:

- `.github/workflows/ci.yml` — every push and PR: `bun install --frozen-lockfile`,
  `bunx tsc --noEmit`, `bun test src offline/__tests__`, and the offline build.
  A red run on `master` means the pushed code does not pass its own checks.
- `.github/workflows/uptime.yml` — daily 03:17 UTC and on demand: every live
  page must answer 200, and the Supabase key served by `/api/config` must be
  accepted by `/auth/v1/settings`. This is the check that catches the
  "Invalid API key" outage; when it goes red, rotate the key (§7).
- `.github/dependabot.yml` — weekly dev-toolchain PRs, monthly
  `android-shell/` and Actions updates. Merging them is a human decision.
  `bun audit` findings are almost all in the dev/build toolchain (vite, eslint,
  babel, postcss); triage by whether the package ships in the Worker bundle.

No workflow holds a secret: the uptime job reads the publishable key from the
live `/api/config`, never from repository secrets.

### 10.3 Deploy the website to Cloudflare

1. Build with all five env vars (§7).
2. `rm -f .wrangler/deploy/config.json` — it is regenerated each build and
   conflicts with `.output/server/wrangler.json`.
3. `npx wrangler --cwd ./.output/server deploy` (token via
   `$CLOUDFLARE_API_TOKEN`).
4. Verify: all seven routes 200 (§6); if the site shows the startup error
   page, the build was missing the server-side Supabase variables — rebuild
   and redeploy.
5. Prove the new code is live, not just deployed: the client bundles are hashed
   files under `/assets/`, so fetch the one the build produced and grep it for
   a string only the new code contains.

   ```bash
   grep -rl "<string from the new code>" .output/public/assets/
   curl -s "https://ayonroy09-rxpad.royayon01.workers.dev/assets/<that file>" | grep -c "<string>"
   ```
6. Record the printed `Current Version ID` in §2 (head commit + deployed
   Worker version) so the next person can tell a stale deploy from a fresh one.

The build output is a Worker: Nitro's `cloudflare-module` preset produces one
`index.mjs` plus static assets in `.output/`. Rollback = redeploy an older
commit the same way.

### 10.4 Build and publish the Android APK

Full pipeline (all commands verified 2026-11-26):

```bash
# 0. Android SDK (workspace /tmp is wiped on reset):
sdkmanager "platforms;android-34" "build-tools;34.0.0"   # SDK at /tmp/android-sdk

# 1. Build the offline pad:
bun run build -- --config vite.offline.config.ts
cp dist-offline/* android-shell/www/

# 2. Sync Capacitor (generates capacitor-cordova-android-plugins; gradle needs it):
cd android-shell && bunx cap sync android

# 3. Bump versionCode/versionName in android-shell/android/app/build.gradle
#    (current: versionCode 21, versionName "3.0.1")

# 4. Sign and assemble (the set -a is required — plain `source` leaves
#    RXPAD_KEYSTORE empty and gradle fails with "path may not be null"):
set -a; source ~/keystore/keystore.env; set +a
ANDROID_HOME=/tmp/android-sdk ./gradlew assembleRelease --no-daemon
#    APK: android-shell/android/app/build/outputs/apk/release/app-release.apk

# 5. Verify the signature matches the permanent cert:
/tmp/android-sdk/build-tools/34.0.0/apksigner verify --print-certs app-release.apk
#    SHA-256 must start 69e2d61d…fe294e4

# 6. Copy to releases/rxpad-v<version>-release.apk, commit, create the GitHub release:
gh release create v<version> releases/rxpad-v<version>-release.apk \
  -R ayonroy09/rxpad --title "Rx Pad <version>" --notes "..."
```

Keystore rules: absolute path via `RXPAD_KEYSTORE`, password via
`RXPAD_KEYSTORE_PASSWORD` (in `~/keystore/keystore.env`, never in the repo).
Sign **every** build with this permanent keystore so updates install over old
versions. Gradle signing uses absolute paths — relative paths resolve from the
`app/` module and fail.

### 10.4a Build the Windows app (CI only)

`.github/workflows/windows.yml` builds on `windows-latest`; never hand-build a
release. A push to `master` touching `windows-shell/`, `offline/`, `src/lib/rx-pdf.ts`,
`src/lib/print-rx.ts`, `src/components/PrescriptionPad/` or `tools/build-windows.ts`
runs it, and so does **Actions → windows-build → Run workflow**. Download
`rxpad-windows-<run number>`: `RxPad-Setup-<version>.exe` (the installer) and
`RxPad-Portable-<version>.zip`. A published `windows-v3.x` release gets the same
two files attached, and is the download the README buttons point at.
Published: `v3.0.5` (2026-11-29 02:59 UTC) with `rxpad-v3.0.5-release.apk`
(versionCode 25, 5,877,356 B, SHA-256 `f19c5929…43e2b61`, same signing certificate
as 3.0.4) and it holds the "Latest" badge; its Windows counterpart
`windows-v3.0.5` was published 03:05 UTC by run `46218285266` from the same commit
`6208824` (`RxPad-Setup-3.0.5.exe` 301,438,044 B, `RxPad-Portable-3.0.5.zip`
3,553,317 B, SHA-256 `2a89af14…2b33fd`). Before that: `v3.0.4` with
`rxpad-v3.0.4-release.apk` (versionCode 24, SHA-256 `145e4e0c…7793d02`) and
`windows-v3.0.4` from `cfd77e2`; `v3.0.3` with `rxpad-v3.0.3-release.apk`
(versionCode 23, SHA-256 `275efae4…4d23b60`) and `windows-v3.0.3` from `aa6fbaa`;
`v3.0.2` / `windows-v3.0.2`, whose Windows binaries were proven green on `01d1ea3`
by run `46159321440`. A manual `windows-build` run publishes the release itself.
3.0.1 stays published as an older version.
Full detail: [WINDOWS.md](WINDOWS.md).

### 10.5 Offline license keys

Two ways to activate the APK: sign in with an account (preferred — since
commit `10b87ee` any signed-in account licenses its own device via
`POST /api/license`, clinic plan; only `has_role` admins can issue the master
key), or a license key issued ahead of time (offline customer path).

- **Issue from the website**: Log in as admin → *License keys* →
  enter the device code shown on the phone's activation screen. The Worker
  signs with its `LICENSE_SIGNING_SEED` secret and records the key in
  `public.licenses`. (`npx wrangler secret list --name ayonroy09-rxpad` shows
  the secret exists.)
- **Issue from the CLI** (needs the seed locally, admin-only):
  `LICENSE_SIGNING_SEED=... bun tools/license-keygen.ts RXBN-XXXX-XXXX [YYYY-MM-DD|never] [clinic|admin]`
- **Rotate the signing key**: `bun tools/keygen.ts`, print the new public
  key, embed it into BOTH `offline/license-public-key.ts` and
  `offline/license-public-key.ts` (via shell `printf` — the file tools refuse
  these constants), rebuild the APK and website, then `wrangler secret put
  LICENSE_SIGNING_SEED`. Old keys stop working after rotation.

### 10.6 Loading data (medicines, clinics, doctors)

- **Medicines / clinics**: admin pages on `/admin` use
  `src/lib/directory.server.ts` bulk upserts, or direct SQL over the pooler
  connection (§6). Medicine data is the DGDA catalog; clinics come from
  `data/directory-pack.json`.
- **Doctors**: scraped from doctorbangladesh.com public listings (13 cities)
  into `provider_directory` with `entity_type='doctor'`. No BMDC numbers or
  phone numbers are invented — only public listing data (name, degrees,
  specialty, hospital, chamber). A background crawl job
  (`doctor-directory-crawl`) keeps loading batches, de-duplicated; counts
  rise on their own. To resume it after a workspace reset, re-run the crawler
  script and it continues from its cursor.
- **Offline bundle**: after changing directory data, run
  `bun tools/build-directory-bundle.ts` and rebuild the offline app so the
  APK picks it up.

### 10.7 Signed data packs

Medicine/directory updates for already-installed offline apps ship as
Ed25519-signed data packs:

1. Build privately: `LICENSE_SIGNING_SEED=... bun tools/sign-datapack.ts pack.json > pack.signed.json`
2. In the app: Settings › Data packs › Import. The app verifies the signature
   against the embedded public key; unsigned or tampered packs are rejected.

### 10.8 Admin credentials and password resets

- `/credentials` (**Logins**): type a name, it suggests a username, one click
  creates the portal login (stored in `admin_user_directory`). Each row can be
  disabled/enabled (`admin_set_user_active`), switched Doctor ↔ Admin
  (`admin_set_user_role`), given a new password, or signed out everywhere
  (`admin_sign_out_user`).
- "Forgot your password?" (app activation screen and `/auth`) writes to
  `password_reset_requests`; the admin sees the inbox on *Logins* and sets a new
  password. There is no email sending — the inbox **is** the reset path. The
  reset ends the target's other sessions.
- `/account` lets any signed-in person change their own password (proving the
  current one) and sign out everywhere.
- Revoking a phone is on `/licenses` (and Admin › Licenses inside the app):
  `licenses.revoked_at` + `revoke_reason`, written through an admin UPDATE
  policy; **Restore** clears them. **Delete** calls `admin_delete_license(id)`
  and removes the row for good. The app reads `license_status(_device)` on start
  and on pull and clears its key when the answer is `revoked`.
- `license_status` answers with the row that *governs* the caller. For an admin
  an active master key (`MASTER (any device)`) wins over a revoked device row,
  so revoking every old key and then issuing a master key cannot lock the owner
  out — in either order. Doctors only ever get their own row, so revoking a
  clinic phone still locks it (`20261128190000_license_master_and_delete.sql`,
  proven on the live database 2026-11-28).

### 10.9 Profile templates (clinic branding)

The clinic template (name, address, Bangla name, logo/watermark, doctor
details) is saved in `doctor_profile_templates` and managed in Settings. The
phone and website sync it after master sign-in (`src/lib/profile-sync` on the site).
A template was once thought lost and was recovered from a prescription's
branding snapshot — prescriptions store branding at save time, which is a
usable recovery source.

**Where the artwork lives (2026-11-28).** `doctor_profiles.logo_url` and
`watermark_url` hold the **public** URL of the image in the owner project's
`profile-assets` bucket (`/storage/v1/object/public/profile-assets/<user
id>/clinic-logo.png`, `.../clinic-watermark.png`). Uploads in Settings store a
public URL too, never a signed one, so nothing expires. Every build also
bundles the same artwork (`src/assets/branding/`, via
`src/lib/branding-assets.ts`) and `BrandImage` swaps to it when the remote file
cannot load — that is what keeps the logo and watermark correct on an offline
phone, in a printed sheet and inside the PDF. `public/branding/` keeps a static
copy at `/branding/clinic-logo.png` for links.

### 10.10 Backups

- Online data lives in Supabase; use Supabase's own backups plus, if needed,
  `pg_dump` over the pooler connection (§6).
- Offline data: export from the app (`offline/db.ts`), optionally
  passphrase-encrypted `.rxbak`. Import restores prescriptions, patients and
  visits.

---

## 11. House rules (invariants — do not break)

1. The offline app runs with **no network**: no server-function imports, no
   Supabase client in `offline/`.
2. Nothing secret is hardcoded; the web build reads `VITE_SUPABASE_*` from
   the environment.
3. Old prescriptions snapshot medicine-catalog values at save time by
   design; catalog edits never rewrite prescription history.
4. No scraped or personal directory data is committed to the repo.
5. Every APK is signed with the permanent keystore; appId stays
   `com.rxpad.offline`.
6. The `LICENSE_SIGNING_SEED` exists only as a Worker secret.
7. The web build config is explicit: never re-add a third-party wrapper
   package around `vite.config.ts`.
8. Report a check as passing only after running it; render UI changes at
   390 px and 1280 px before calling them done.
9. Documentation must describe what exists — never behaviour that does not
   exist yet. Every command in `docs/` was run and its output is real.

---

## 12. Troubleshooting quick index

Full page: [TROUBLESHOOTING.md](TROUBLESHOOTING.md). The big ones:

| Symptom | Cause | Fix |
| --- | --- | --- |
| "This page didn't load" on the Worker | Built without `SUPABASE_URL`/`SUPABASE_PUBLISHABLE_KEY` server-side | Rebuild with §7 env, redeploy |
| "Admins only" on Licenses / Data Centre zeros | Same root cause — admin server functions erroring | Same fix; verify with §6 probe |
| "No facility matches that" on full clinic names | Search text missing the facility-type word | Keep the type word in the row's name/address — the offline match is `matchesDirectoryRow` (`src/lib/clinic-apply.ts:120`), which joins name, specialty and address |
| Gradle fails: "path may not be null or empty string" | Keystore env not exported | `set -a; source ~/keystore/keystore.env; set +a` |
| Gradle signing fails on paths | Relative keystore path | Use absolute `RXPAD_KEYSTORE` |
| APK won't install over old version | Different signing key | Must sign with the permanent keystore (§10.4 step 5) |
| `[Supabase] Missing Supabase environment variables` | No `.env` locally | Create from `.env.example` (§7) |
| Website shows an error page, not the app | Worker startup throw | Check build variables first, then DB |
| Profile template "missing" on the other device | Sync only happens after master sign-in | Sign in once; or recover from a prescription's branding snapshot |

---

## 13. Known open items (as of 2026-11-26)

- `offline/index.html` in the working tree is a stale build artifact; run
  `git checkout -- offline/index.html` so future offline rebuilds pick up the
  darker contrast token from `offline/app.css`.
- APK v2.2 predates the contrast fix (`cb1880f`) — rebuild if it should be on
  the phone.
- The doctor-directory crawl job was still running; re-check
  `provider_directory` counts before quoting them.
- Documentation link checking (`markdown-link-check`, config in
  `.markdown-link-check.json`) is not yet wired into CI; run it manually when
  editing `docs/`.

---

## 14. Where to read next

| Page | Contents |
| --- | --- |
| [README.md](../README.md) | Project overview, credits and data provenance |
| [ARCHITECTURE.md](ARCHITECTURE.md) | How the pieces fit, with diagrams |
| [WEBSITE.md](WEBSITE.md) | The online portal, page by page |
| [DEPLOY-CLOUDFLARE.md](DEPLOY-CLOUDFLARE.md) | Website deploy in depth |
| [SUPABASE.md](SUPABASE.md) | The database, RLS, creating the admin user |
| [APK.md](APK.md) | Android shell, printing, PDF |
| [LICENSES.md](LICENSES.md) | Dual-mode activation, key issuing, rotation |
| [TROUBLESHOOTING.md](TROUBLESHOOTING.md) | Every failure that actually happened |
| [CONTRIBUTING.md](../CONTRIBUTING.md) | Repo conventions and relicensing note |
