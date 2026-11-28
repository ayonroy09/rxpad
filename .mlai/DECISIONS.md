# Decisions

## Server environment (2026-11-26)
- Website server functions read Supabase settings through `src/lib/server-env.ts`: `process.env` first, then the `VITE_SUPABASE_*` values baked in at build time. The deployed Worker has no `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` bindings, and without the fallback every admin page (Licenses, Data Centre) failed with "Admins only" because `requireSupabaseAuth` threw before reaching the database. Never re-add a hard dependency on runtime vars.

## License issuance (2026-11-26)
- `POST /api/license` (`src/routes/api/license.ts`) issues or returns the signed license for a device, admin-only (`has_role` + user JWT). `{"device":"*"}` issues the master key; a device code issues one for that phone. Signing uses the Worker secret `LICENSE_SIGNING_SEED` only; the app never holds the seed.
- The app's Pull reads `licenses` (formatted label, `MASTER (any device)`, legacy raw hex) and calls `/api/license` when no row matches, then activates. A master row exists so already-installed builds activate.

## Handoff documentation (2026-11-26)
- `docs/HANDOFF.md` is the canonical takeover document: system map, live URLs/IDs, secrets map, every workflow (Cloudflare deploy, APK build, licenses, data loads, data packs, backups) and invariants. Keep it updated when infrastructure changes; dated facts in it (row counts, versions, head commit) must be re-checked, not trusted.
- Secrets are never written into docs: publishable values appear as `sb_publishable_...` placeholders; passwords/seeds are referenced by location only.

## Offline licenses (2026-11-26)
- Keys are Ed25519-signed offline (8-byte device payload + signature, Crockford base32) in `src/lib/license.ts`; apps verify with the public key embedded in `offline/license-public-key.ts`. The matching signing seed lives ONLY as the Cloudflare Worker secret `LICENSE_SIGNING_SEED` on Worker `ayonroy09-rxpad` (never in the repo, Vault or .env; unreadable after upload — rotate with `bun tools/keygen.ts` and rebuild everything).
- Issue keys from the admin website (Licenses page), `POST /api/license`, or `LICENSE_SIGNING_SEED=... bun tools/license-keygen.ts RXBN-XXXX-XXXX [YYYY-MM-DD|never] [clinic|admin]`. `tools/license-keygen.ts` imports `signLicense` from `src/lib/license.ts`: one licence module, no copies.
- Issued-key records: `public.licenses` in the owner Supabase project (`supabase/migrations/20261126000000_create_licenses.sql`), admin-only RLS via `has_role`; the app never needs the service-role key.

## Legacy v2 removed (2026-11-28)
- `v2/` (the abandoned Rx Pad 2.0 rewrite) is deleted: its app went in `51ddb9b`, its six leftover helpers and tests were dead duplicates of `src/lib/license.ts`, the Supabase client and `offline/license-public-key.ts`, and `v2/src/sheets.ts` fetched any URL a user pasted with no allow-list (SSRF, CWE-918).
- Do not restore a second copy of the licence verifier, the Supabase client, the public key or a user-URL fetcher. The one licence module is `src/lib/license.ts`, pinned by `src/lib/__tests__/license.test.ts` (tampered, master-key and expiry cases).
- GitHub release tags `v2.x` are APK version numbers, not the old `v2/` folder.

## Automation with no human in the loop (2026-11-28)
- `.github/workflows/ci.yml` gates every push/PR on install, `tsc --noEmit`, `bun test src offline/__tests__` and the offline build.
- `.github/workflows/uptime.yml` runs daily: live pages must answer 200 and the key from `/api/config` must be accepted by Supabase `/auth/v1/settings` — the check that catches a rotated/dead publishable key.
- `.github/dependabot.yml` opens weekly/monthly update PRs; no workflow holds a secret.

## Windows shell (2026-11-28)
- `windows-shell/` is Tauri 2, one shell only (no Electron). The web app sees exactly one native surface, `window.RxNative`, injected from `windows-shell/shell/rx-native.js` — the same shape as the Android bridge in `MainActivity.java`, so `offline/native.ts` needs no per-platform branch.
- Privileged work stays in Rust behind typed `#[tauri::command]`s (save PDF, backup file, site window, menu); the renderer has no shell or filesystem access. Capabilities are per-window in `windows-shell/src-tauri/capabilities/`.
- PDF printing on Windows goes through WebView2 `PrintToPdf` (`windows-shell/src-tauri/src/print.rs`), so the file is real A4 text, not an html2canvas screenshot. `src/lib/rx-pdf.ts` prefers `savePdfNative` and only falls back to the raster path when no native printer exists.
- Android keeps the screenshot PDF path: a dialog-free vector PDF would need `PrintDocumentAdapter`'s package-private `Layout/WriteResultCallback` constructors, which the SDK hides. Do not add a reflection hack for it; `RxNative.printHtml` (system print dialog, "Save as PDF") remains the vector option on the phone.

## Windows releases (2026-11-28)
- Android and Windows ship in separate releases: APK under `v2.x`/`v3.x`, Windows under `windows-v2.x`/`windows-v3.x` (`windows-v2.14` published 2026-11-28). Windows releases are created with `--latest=false` so Android stays the repo's Latest.
- Asset names are fixed and space-free: `RxPad-Setup-<version>.exe` and `RxPad-Portable-<version>.zip`; the workflow copies Tauri's output to those names.
