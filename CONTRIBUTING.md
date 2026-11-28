# Contributing to Rx Pad

This is the owner's private, proprietary project (see [LICENSE](LICENSE)) —
it does not accept outside contributions. The rules below are for the owner
and the owner's AI assistants working in this repository.

## Ground rules

- **Never commit secrets.** No `.env`, keystores, signing seeds, passwords or
  real patient data. `.gitignore` covers the usual paths; if you add a new
  env var, document it in `.env.example` with a placeholder value.
- **No real patient or doctor data** in tests, fixtures, screenshots or issues.
- **Offline stays offline.** Code under `offline/` must never import server
  functions or the Supabase client.
- **Medicine catalog data is not committed.** See `MEDICINE_DATA.md` for
  licensed sources; do not scrape retail sites (MedEx, Arogga) into the repo.
- **Prescription correctness beats convenience.** Old prescriptions snapshot
  catalog values on purpose so later edits cannot change history — keep that
  invariant in any catalog change.

## Workflow

1. Branch from `master` (the default branch here; there is no `main`).
2. Make the change with tests where the logic is testable (`src/lib/__tests__/`).
3. Run the checks locally:

   ```bash
   bun run lint
   bun test src
   bun run build
   ```

4. Open a pull request describing what changed and why.

## Ship checklist — after every update

A change is finished only when all five surfaces below match the code. Skipping
one is how "the site still shows the old thing" and "the docs name an old
commit" happen; both have happened in this project.

1. **Code and tests.** `bunx tsc --noEmit` and `bun test src offline/__tests__`.
   That is the whole suite: the legacy `v2/` helpers were deleted on 2026-11-28,
   so there is no second test target. UI work also needs a render at 390 px and
   1280 px.
2. **GitHub.** Commit, push to `master`, and publish a release when the APK
   changes (`.apk` in `releases/`, SHA-256 in the release notes). A push that
   touches `windows-shell/`, `offline/`, `src/lib/rx-pdf.ts`, `src/lib/print-rx.ts`
   or `tools/build-windows.ts` also runs `.github/workflows/windows.yml`; check
   that run is green before calling the change done, and attach its two artifacts
   to the release when the Windows app changes (see `docs/WINDOWS.md`).
3. **Cloudflare.** Rebuild with all five Supabase env vars and deploy; then
   load `/`, `/auth`, `/licenses`, `/credentials`, `/settings` and confirm 200,
   and confirm the new code is in the served bundle (fetch the hashed asset and
   grep for a string only the new code has). Record the new version ID.
4. **Supabase.** Apply any new migration, then re-count the tables the Data
   Centre shows (below) with an admin session so the numbers in the docs are
   real, not remembered.
5. **Docs.** Update, in the same commit as the code wherever possible:
   - `README.md` — current release, versionCode, SHA-256, `docs/` index.
   - `docs/HANDOFF.md` — head commit, deployed Worker version, row counts and
     their checked-on date.
   - `docs/APK.md` — release table and build commands, when the APK changes.
   - `docs/SUPABASE.md` — schema or count changes.

The live counts to re-check (2026-11-27): `medicine_catalog` 18,240;
`provider_directory` 8,170 (5,166 doctors, 3,004 clinics); `doctor_profiles` 1;
`doctor_profile_templates` 1; `patients` 0; `prescriptions` 1; `licenses` 5.

```bash
# counts, as admin, through the same REST path the Data Centre uses
SUPA=https://thqwipkpcblhwhaimxcd.supabase.co
TOK=$(curl -s -X POST "$SUPA/auth/v1/token?grant_type=password" \
  -H "apikey: $VITE_SUPABASE_PUBLISHABLE_KEY" -H "Content-Type: application/json" \
  -d '{"email":"admin@rx.local","password":"<admin password>"}' \
  | python3 -c "import sys,json;print(json.load(sys.stdin)['access_token'])")
for t in medicine_catalog provider_directory doctor_profiles licenses; do
  curl -s -D - -o /dev/null "$SUPA/rest/v1/$t?select=*&limit=1" \
    -H "apikey: $VITE_SUPABASE_PUBLISHABLE_KEY" -H "Authorization: Bearer $TOK" \
    -H "Prefer: count=exact" | grep -i content-range
done
```

## Conventions

- TypeScript strict mode; paths use the `@/` alias for `src/`.
- Prettier + ESLint are enforced by `bun run lint`; run `bun run format` if
  lint flags formatting.
- UI components follow the shadcn/ui patterns already in `src/components/ui/`.
- Commit messages: short imperative subject line, details in the body.

## Reporting bugs

Include: what you did, what you expected, what happened, app build (web or
Android), and console/log output with any personal details removed.
