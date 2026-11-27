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
- Keys are Ed25519-signed offline (8-byte device payload + signature, Crockford base32) in `src/lib/license.ts`; apps verify with the public key embedded in `offline/license-public-key.ts` and `v2/src/license-public-key.ts`. The matching signing seed lives ONLY as the Cloudflare Worker secret `LICENSE_SIGNING_SEED` on Worker `ayonroy09-rxpad` (never in the repo, Vault or .env; unreadable after upload — rotate with `bun tools/keygen.ts` and rebuild everything).
- Issue keys from the admin website (Licenses page), `POST /api/license`, or `LICENSE_SIGNING_SEED=... bun tools/license-keygen.ts RXBN-XXXX-XXXX [YYYY-MM-DD|never] [clinic|admin]`.
- Issued-key records: `public.licenses` in the owner Supabase project (`supabase/migrations/20261126000000_create_licenses.sql`), admin-only RLS via `has_role`; the app never needs the service-role key.
- The v2 app's master tab signs in to the same Supabase project as the website (admin@rx.local).
