# Deploy the website to Cloudflare

The site is a TanStack Start app that builds with Nitro's `cloudflare-module`
preset, so the build output *is* a Worker: one `index.mjs` plus static assets.
Nothing else is needed — no server to keep alive, no container.

The current deployment:

| Item | Value |
| --- | --- |
| URL | <https://ayonroy09-rxpad.royayon01.workers.dev> |
| Worker name | `ayonroy09-rxpad` (from the build, `.output/server/wrangler.json`) |
| Plan | Workers Free |

## One-time setup

1. Create a Cloudflare account.
2. Create an API token: <https://dash.cloudflare.com/profile/api-tokens> →
   *Create Token* → template **Edit Cloudflare Workers**.
3. Copy your Account ID from the Workers dashboard overview page.
4. In this workspace, save both in **Settings → Vault** as
   `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` (or export them in the
   shell). Never commit them.

## Build

The build bakes the Supabase project into the Worker. A build without these
variables produces a Worker that throws on the first request — this is exactly
the failure described in [TROUBLESHOOTING.md](TROUBLESHOOTING.md).

**Guard:** `npm run build` runs `tools/require-build-env.ts` first, and it
fails the build when `VITE_SUPABASE_URL` or `VITE_SUPABASE_PUBLISHABLE_KEY`
(the `SUPABASE_*` names also satisfy it, either exported or in `.env`) are unset,
so a broken Worker can no longer be produced by accident.

```bash
SUPABASE_URL=https://<project-ref>.supabase.co \
SUPABASE_PUBLISHABLE_KEY=sb_publishable_... \
VITE_SUPABASE_URL=https://<project-ref>.supabase.co \
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_... \
VITE_SUPABASE_PROJECT_ID=<project-ref> \
npm run build
```

Real output (trimmed):

```
✓ built in 773ms
[info] [nitro] Using auto generated worker name: `ayonroy09-rxpad`
[info] Generated .output/server/wrangler.json
[info] Generated .wrangler/deploy/config.json
```

The `VITE_*` copies are inlined into both bundles, and the server functions read
them back through `src/lib/server-env.ts`, so **the Worker works with no runtime
vars at all**. `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` as Worker vars are
optional overrides — earlier runs deployed without them and every admin page
failed with "Admins only" (the server threw "Missing Supabase environment
variable(s)" before it reached the database).

## Deploy

```bash
cd .output/server
npx wrangler deploy
```

Set the signing secret once per Worker (key issuing needs it):

```bash
npx wrangler secret put LICENSE_SIGNING_SEED --name ayonroy09-rxpad
```

Check what is set:

```bash
npx wrangler secret list --name ayonroy09-rxpad
```

The DNS name is assigned by Cloudflare from the Worker name and your account
subdomain, so a fresh deploy lands on
`https://<worker-name>.<account-subdomain>.workers.dev`.

> Deploying from this workspace shell is blocked by policy; run the two commands
> above from your own terminal with the token exported. The commands themselves
> are the standard Wrangler path and the current site was deployed this way.

## Verify

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://ayonroy09-rxpad.royayon01.workers.dev/
```

`200` means the Worker and its assets are serving. Then check the bundle was
built against the right database:

```bash
curl -s https://ayonroy09-rxpad.royayon01.workers.dev/assets/index-Cwt0ddKE.js \
  | grep -o "<project-ref>" | sort -u
```

If that prints nothing, the Worker was built without the Supabase variables —
rebuild and redeploy.

Finally open the site on a phone width, sign in, and check *Data Centre* shows
the counts from [SUPABASE.md](SUPABASE.md).

## Update and roll back

- Update: rebuild (same environment variables) and `npx wrangler deploy` again.
  Each deploy creates a new version.
- Roll back: `npx wrangler deployments list --name ayonroy09-rxpad`, then
  `npx wrangler rollback --name ayonroy09-rxpad`.
- Custom domain: Workers dashboard → your Worker → *Settings* → *Domains &
  Routes* → *Add custom domain*. The DNS record is created for you when the
  zone is on the same Cloudflare account.
