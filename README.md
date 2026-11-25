# Rx Pad (RxBN)

An offline-first prescription pad for doctors, with an Android app and an
optional online (Supabase) mode. Built with TanStack Start, React 19,
Tailwind CSS 4 and Capacitor 6.

- **Offline Android app** (`offline/`): IndexedDB storage, bundled medicine
  catalog, Ed25519-signed license keys, A4 PDF export, native printing.
  Runs with no network at all.
- **Online web app** (`src/`): the same prescription pad backed by Supabase
  (auth, prescription history, medicine catalog, admin license issuing).

## Requirements

- [Bun](https://bun.sh) 1.1+
- Node 20+ (for tooling)
- For the Android build: JDK 17, Android SDK 34, Capacitor CLI

## Setup

```bash
bun install
cp .env.example .env   # then fill in your Supabase URL and publishable key
bun run dev            # online web app on http://localhost:8080
```

`VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are required for the
online app; use the publishable (anon) key only — row-level security protects
the data, and the service-role key must never appear in client code.

## Building the offline Android app

```bash
# 1. Build the offline bundle (own Vite config, no Supabase, no server code)
bun run build -- --config vite.offline.config.ts   # outputs dist-offline/

# 2. Bundle the medicine catalog (kept out of git — see MEDICINE_DATA.md)
#    place your catalog at offline/public/medicines.json before step 1

# 3. Copy into the Android shell and build
cp -r dist-offline/* android-shell/www/
cd android-shell && npx cap copy android && ./gradlew assembleDebug
```

Debug APK: `android-shell/android/app/build/outputs/apk/debug/`.
Release builds need signing (see `docs/ARCHITECTURE.md`).

## Configuration

All configuration is environment-based; see [.env.example](.env.example).
Server-only secrets (`LICENSE_SIGNING_SEED`) are read in admin-gated server
functions and never reach the client bundle.

## License keys for the offline app

Licenses are Ed25519-signed keys bound to a device code (`RXBN-XXXX-XXXX`).
Generate the signing key pair:

```bash
bun tools/keygen.ts
```

Then set the printed seed as `LICENSE_SIGNING_SEED` in the server environment
and paste the printed public key into `offline/license-public-key.ts`.
Admins issue keys from the online app's admin page; signing happens
server-side only.

## Medicine catalog

The catalog is **not** in this repository. Build it from a licensed source and
place it at `offline/public/medicines.json`. Read [MEDICINE_DATA.md](MEDICINE_DATA.md)
for the recommended DGHS/DGDA sources, the column mapping, and the rule
against scraping retail sites.

## Troubleshooting

- **Online app shows an empty Supabase error** — `.env` is missing or the
  publishable key was not copied; restart `bun run dev` after editing `.env`.
- **Offline build cannot find medicines** — `offline/public/medicines.json`
  was absent at build time; add the catalog and rebuild `dist-offline`.
- **Android print does nothing** — known Android WebView issue; the app falls
  back to an in-page PDF (`src/lib/rx-pdf.ts`), use "Save PDF".
- **`This key is not valid` on license entry** — the key was signed with a
  different seed than the public key embedded in the build; regenerate and
  rebuild.
- **Gradle fails on release** — `RXPAD_KEYSTORE` must be an absolute path to
  your keystore, and `RXPAD_KEYSTORE_PASSWORD` must be set; neither file is
  stored in this repository.

## Development

```bash
bun run lint      # ESLint + Prettier
bun test src      # unit tests (bun test)
```

Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request, and
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how the two app modes fit
together.
