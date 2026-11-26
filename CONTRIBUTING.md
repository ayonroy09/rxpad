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

1. Fork, then create a branch from `main`.
2. Make the change with tests where the logic is testable (`src/lib/__tests__/`).
3. Run the checks locally:

   ```bash
   bun run lint
   bun test src
   bun run build
   ```

4. Open a pull request describing what changed and why.

## Conventions

- TypeScript strict mode; paths use the `@/` alias for `src/`.
- Prettier + ESLint are enforced by `bun run lint`; run `bun run format` if
  lint flags formatting.
- UI components follow the shadcn/ui patterns already in `src/components/ui/`.
- Commit messages: short imperative subject line, details in the body.

## Reporting bugs

Include: what you did, what you expected, what happened, app build (web or
Android), and console/log output with any personal details removed.
