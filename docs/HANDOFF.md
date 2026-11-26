# Handoff guide

Everything another developer or agent needs to take over Rx Pad: what exists,
where it runs, which account owns what, and how to do every routine job.
Secrets are never written here — each one names where it lives instead.

## The system in one page

| Piece | What it is | Where it lives |
| --- | --- | --- |
| Website | TanStack Start app (React, SSR) — sign-in, prescription builder, history, admin pages | Cloudflare Worker `ayonroy09-rxpad`, live at <https://ayonroy09-rxpad.royayon01.workers.dev> |
| Database | Postgres with row-level security: prescriptions, patients, profiles, medicine catalog, provider directory, licenses | Supabase project `thqwipkpcblhwhaimxcd` (Tokyo, `ap-northeast-1`) |
| Android app | Capacitor 6 shell around the offline pad (`offline/` + `android-shell/`) | Signed APKs under `releases/` and GitHub Releases |
| v2 pad | React + Vite rewrite of the prescription pad used by the offline app | `v2/` in this repo |
| Keys | Ed25519-signed offline activation keys | Verified in-app with the embedded public key; issued from the website's admin page |

The repo is the private GitHub repository `ayonroy09/rxpad`, branch `master`.

## Accounts and secrets (where each lives)

| Secret | Where it lives | Never do |
| --- | --- | --- |
| Cloudflare API token + account ID | ML AI Code Vault (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`) or the owner's own records | commit, paste in chat, bake into builds |
| Supabase database password | Owner's own records (set at project creation) | commit; the app never needs it — only psql/psycopg2 admin work does |
| Supabase publishable key | Public by design; in Supabase → Settings → API | confuse it with the service-role key |
| Supabase service-role key | Supabase → Settings → API | put it in any client, build or repo file |
| `LICENSE_SIGNING_SEED` | Cloudflare Worker secret on `ayonroy09-rxpad` (`npx wrangler secret list`) | repo, .env, Vault; it is unreadable after upload — rotate by rebuilding everything |
| Android keystore | `~/keystore/rxpad.keystore` on the build machine, password in `~/keystore/keystore.env` | lose it — new APKs could not install over old ones |
| Admin login | Created in Supabase Auth; username `admin` maps to `admin@rx.local` | share; RLS makes the `admin` role the only key to admin pages |

## Routine jobs

### Work on the code

```bash
bun install
cp .env.example .env    # fill VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY
bun run dev             # website on http://localhost:8080
bun test src            # main app tests
cd v2 && bun test src   # pad tests
bunx tsc --noEmit       # type check
```

Invariants (breaking these broke things before):

- `offline/` never imports server functions or the Supabase client — no network.
- Old prescriptions snapshot medicine-catalog values at save time; catalog edits
  must never rewrite prescription history.
- Env-based config only; nothing hardcoded (`vite.config.ts`, `.env.example`).
- The website build wraps `@lovable.dev/vite-tanstack-config`; do not add its
  plugins manually in `vite.config.ts`.

### Deploy the website

Full guide: [DEPLOY-CLOUDFLARE.md](DEPLOY-CLOUDFLARE.md). Short form:

```bash
SUPABASE_URL=https://thqwipkpcblhwhaimxcd.supabase.co \
SUPABASE_PUBLISHABLE_KEY=sb_publishable_... \
VITE_SUPABASE_URL=https://thqwipkpcblhwhaimxcd.supabase.co \
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_... \
VITE_SUPABASE_PROJECT_ID=thqwipkpcblhwhaimxcd \
bun run build
cd .output/server && npx wrangler deploy
```

A build without those variables produces a Worker that throws on first request
(the site shows an error page) — this is the most common failure; see
[TROUBLESHOOTING.md](TROUBLESHOOTING.md).

### Load data into the database

Direct DB access for admin work (schema changes, bulk loads):

```bash
psql "postgresql://postgres.thqwipkpcblhwhaimxcd:<db-password>@aws-0-ap-northeast-1.pooler.supabase.com:5432/postgres?sslmode=require"
```

- **Medicines**: shared catalogue in `medicine_catalog` (scraped from MedEx via
  the admin page's batch importer); offline bundle `offline/public/medicines.json`
  (18,240 DGDA products).
- **Clinics**: 3,004 facilities in `provider_directory` (`entity_type='clinic'`),
  from `data/directory-pack.json`; rebuild the offline bundle with
  `bun tools/build-directory-bundle.ts`.
- **Doctors**: `provider_directory` rows with `entity_type='doctor'`, scraped
  from doctorbangladesh.com (scraper: `src/lib/scrape.server.ts`, batch import
  from the admin page; same shape as the clinic rows, `source_name='doctorbangladesh.com'`).
- **Doctor profile templates** (admin): `doctor_profile_templates` stores one
  JSON snapshot of the full header per saved profile, with a partial unique
  index enforcing a single active template per user. Settings edits the active
  template and mirrors it into the legacy `doctor_profiles` row, which is still
  what the prescription pad, print and new-prescription pages read. The
  Android app pulls the templates down as local doctors on master sign-in
  (`v2/src/profile-sync.ts`).
- Schema changes: add a migration in `supabase/migrations/`, apply it with the
  Supabase CLI or psql, and update `src/integrations/supabase/types.ts`.

### Build and publish the APK

Full guide: [APK.md](APK.md). Short form:

```bash
bun run build -- --config vite.offline.config.ts
cp dist-offline/* android-shell/www/
cd android-shell && bunx cap sync android
source ~/keystore/keystore.env
ANDROID_HOME=/tmp/android-sdk cd android-shell/android && ./gradlew assembleRelease --no-daemon
```

Bump `versionCode`/`versionName` in `android-shell/android/app/build.gradle`
first. The APK goes to `android-shell/android/app/build/outputs/apk/release/`,
gets committed under `releases/`, and is attached to a GitHub Release marked
**Latest** (older releases become pre-releases). Sign with the owner keystore
always, so updates install over old installs.

### Issue an offline license key

Full guide: [LICENSES.md](LICENSES.md). Either from the website (admin →
License keys → enter the device code shown in the app) or locally:

```bash
LICENSE_SIGNING_SEED=... bun tools/license-keygen.ts RXBN-XXXX-XXXX [YYYY-MM-DD|never] [clinic|admin]
```

Issued keys are recorded in `public.licenses`; the app verifies signatures with
the embedded public key, never the seed.

## Recovery scenarios

- **Site shows the startup error page** → the Worker was built without the
  Supabase variables; rebuild with them and redeploy.
- **Admin pages say "Admins only"** → you are not signed in as the user with
  the `admin` role in `public.profiles`/`user_roles`; check the role in the
  database, not the password.
- **Data Centre shows 0 counts** → the Worker is up but its Supabase session is
  failing, or the tables are empty; first check the build variables, then count
  rows with psql.
- **Lost signing seed** → generate a new pair (`bun tools/keygen.ts`), update
  the embedded public keys, rebuild app + website, reissue keys.
- **Lost keystore** → installs over old APKs are impossible; publish under a
  new appId or keep the keystore backed up (it currently lives only on the
  build machine).

## House rules

- Personal proprietary license — no redistribution, no commercial use (see
  [LICENSE](LICENSE) and the README "Credits" section for data sources).
- Never commit secrets, keystores, seeds, or real patient data.
- Documentation in `docs/` is written from real runs; when behaviour changes,
  update the page that documents it.
