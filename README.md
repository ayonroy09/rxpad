# Rx Pad (RxBN)

A private, personal prescription pad for doctors, in three pieces that share
one codebase:

- **Website** (`src/`) — TanStack Start + Supabase. Sign in, write prescriptions,
  keep history, issue license keys. Live at
  <https://ayonroy09-rxpad.royayon01.workers.dev>.
- **Android app** (`offline/` + `android-shell/`) — Capacitor 6 shell around the
  same pad, works with no network. Two ways in: an offline license key, or the
  owner's master sign-in to the website.
- **v2 pad** (`v2/`) — the newer React + Vite pad used by the offline app
  (auto-completing clinic, logo watermark, Bangla/English UI).

Both apps are meant to be run and hosted by their owner: your own Supabase
project, your own Cloudflare Worker, your own signed APK.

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
| [docs/LICENSES.md](docs/LICENSES.md) | Issuing offline activation keys |
| [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) | When something broke: real failures and fixes |
| [docs/README.md](docs/README.md) | How the docs set is organized |

## Download the Android app

| Release | APK | Notes |
| --- | --- | --- |
| [v2.6](https://github.com/ayonroy09/rxpad/releases/tag/v2.6) | `rxpad-v2.6-release.apk` | Current. versionCode 12, owner pull now activates the app |
| v2.5 and older | `releases/` in the repo | Previous builds |

The repository is private, so the Releases page and APK download need your
GitHub sign-in. The same file is committed at
`releases/rxpad-v2.6-release.apk` — SHA-256
`3a8653dcea250c69e79c78eeff3aaf667e6cd2073cb7dff8ae2660c6aa831159`.
Every release must be signed with the same key (SHA-256
`69e2d61d…fe294e4`) so updates install over the old version.

Installation and signing: [docs/APK.md](docs/APK.md).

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
`admin` to `admin@rx.local`). The Data Centre and License keys pages only exist
for accounts with the `admin` role.

The offline app:

```bash
cd v2 && bun install && bun run dev     # pad preview on http://localhost:5173
```

## Configuration

All configuration is environment-based ([.env.example](.env.example)):

| Variable | Used by | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | website build | Supabase project URL (public) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | website build | publishable key (public) |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Worker build | same values, baked into the Worker for SSR |
| `VITE_ONLINE_URL` | offline build | owner sign-in link shown in the APK |
| `LICENSE_SIGNING_SEED` | key issuing | Ed25519 seed; never in the repo or the app |
| `RXPAD_KEYSTORE`, `RXPAD_KEYSTORE_PASSWORD` | Android release | signing keystore, build machine only |

Row-level security is the real access control. Never put the service-role key in
the client or in a build.

## Documentation

- [docs/README.md](docs/README.md) — index
- [docs/WEBSITE.md](docs/WEBSITE.md) — the online app and its admin pages
- [docs/DEPLOY-CLOUDFLARE.md](docs/DEPLOY-CLOUDFLARE.md) — build and deploy the website
- [docs/SUPABASE.md](docs/SUPABASE.md) — database, migrations, admin user, data
- [docs/APK.md](docs/APK.md) — build, sign and publish the Android app
- [docs/LICENSES.md](docs/LICENSES.md) — offline activation keys, start to finish
- [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) — real failures and fixes
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — how the pieces fit together

## Bundled data

- `offline/public/medicines.json` — 18,240 DGDA-registered products (brand,
  generic, strength, form, manufacturer), committed so the app works offline.
  Source notes: [MEDICINE_DATA.md](MEDICINE_DATA.md).
- `offline/public/directory.json` — 3,004 hospitals, clinics and diagnostic
  centres, rebuilt from `data/directory-pack.json` with
  `bun tools/build-directory-bundle.ts` and loaded into IndexedDB on first run.

## Development

```bash
bun test src                    # main app unit tests
cd v2 && bun test src           # pad tests
bun run lint                    # ESLint + Prettier
```

See [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## Credits

Data and services this project builds on:

- **Medicine catalogue** — Bangladesh Directorate General of Drug Administration
  (DGDA) registered-drugs list (18,240 products bundled offline) and
  [MedEx](https://medex.com.bd) (live medicine details in the shared catalogue).
- **Doctor directory** — [Doctor Bangladesh](https://doctorbangladesh.com)
  (public doctor listings: name, degrees, specialty, hospital, chamber).
- **Clinic & hospital directory** — the owner's compiled list of 3,004
  facilities; online clinic lookup uses [OpenStreetMap](https://www.openstreetmap.org)
  via Nominatim (© OpenStreetMap contributors, ODbL).
- **Platform** — [Supabase](https://supabase.com) (database + auth),
  [Cloudflare Workers](https://workers.cloudflare.com) (hosting),
  [GitHub](https://github.com) (releases).
- **Open-source libraries** — React, TypeScript, TanStack Start/Router, Vite,
  Tailwind CSS, shadcn/ui, Capacitor, html2canvas-pro, jsPDF, Drizzle and the
  packages in `bun.lock` (each under its own license).

## Licence

Proprietary — personal, non-commercial use by the owner only. See
[LICENSE](LICENSE).
