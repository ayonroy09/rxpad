# Deploy (website Worker)

- Deploy target: Cloudflare Worker `ayonroy09-rxpad` (account `ad3734549b3ea0f01c3bc2edd11dc22f`), https://ayonroy09-rxpad.royayon01.workers.dev
- Full workflow and env vars: `docs/DEPLOY-CLOUDFLARE.md` (canonical). `bun run build` is guarded by `tools/require-build-env.ts` — it exits 1 without the Supabase URL/publishable key, so a broken Worker cannot be built by accident (added 2026-11-26 after repeated Data-Centre-zeros incidents).
- Deploy quirk: the build generates a root-level `.wrangler/deploy/config.json`; wrangler refuses `npx wrangler --cwd .output/server deploy` while it exists ("only applied when it sits alongside the user configuration file"). Move it aside, deploy, move it back:
  `mv .wrangler/deploy/config.json /tmp/ && CLOUDFLARE_ACCOUNT_ID=ad3734549b3ea0f01c3bc2edd11dc22f npx wrangler --cwd .output/server deploy && mv /tmp/config.json .wrangler/deploy/`
- Verify after deploy: download the script via the Cloudflare API (`/accounts/<id>/workers/scripts/ayonroy09-rxpad`) and grep for the Supabase project ref, `sb_publishable`, and expected UI strings — workers.dev itself is not reachable from the sandbox shell.
