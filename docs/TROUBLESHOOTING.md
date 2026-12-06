# Troubleshooting

Each entry is a failure that actually happened in this project, with the cause
and the fix. Work down the list in the order the symptoms appear.

## "This page didn't load — Something went wrong" on the Worker

The deployed Worker was built without the Supabase environment variables, so the
server-side Supabase client throws during startup (`src/integrations/supabase/client.ts`).

Fix: rebuild with `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (plus the
`VITE_*` copies) set, then deploy again — see
[DEPLOY-CLOUDFLARE.md](DEPLOY-CLOUDFLARE.md). Check the fix:

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://<worker-url>/
```

## Local dev: "[Supabase] Missing Supabase environment variables"

`.env` does not exist or is empty. `npm run dev` needs
`VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (see `.env.example`).
Copy it, fill both values, restart the dev server — Vite only reads env at start.

## Data Centre shows 0, or License keys says "Admins only"

In order of likelihood:

1. The signed-in account has no `admin` row in `user_roles` — the pages are
   gated by `has_role`, not by the UI. Insert the row (SQL in
   [SUPABASE.md](SUPABASE.md)).
2. The migrations were not applied to that project, so `licenses` and the admin
   write policies are missing. Apply `supabase/migrations/` in order.
3. The Worker was built against a different project than the one you are
   looking at. Check the bundle carries the expected project ref:

   ```bash
   curl -s https://<worker-url>/assets/index-<hash>.js | grep -o "<project-ref>" | head -1
   ```

Anon reads of these tables correctly return an empty range (`*/0`) because RLS
filters them; a count of 0 without being signed in is not a bug.

## "Invalid API key" on sign-in (website or app)

The Supabase **publishable key was rotated** (Supabase dashboard › Settings › API
Keys). Nothing is wrong with the account, the database or the password: every
request is rejected with `{"message":"Invalid API key"}` before the credentials
are looked at.

The permanent design: the Worker is the only place that needs to know the key.

- `GET /api/config` (`src/routes/api/config.ts`) returns `{ url, key }` from the
  Worker's environment — `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` are read
  first, the build-time values are the fallback (`src/lib/server-env.ts`).
- The app (`offline/online.ts` › `ensureOnlineConfig`) fetches that endpoint once
  per launch, caches it, and falls back to the baked copy when offline. An
  installed APK therefore keeps working through a rotation with no rebuild.

To rotate the key, one command, no code change and no new APK:

```bash
# 1. copy the new publishable key from Supabase › Settings › API Keys
cd .output/server        # after `npm run build` if .output is missing
CLOUDFLARE_ACCOUNT_ID=ad3734549b3ea0f01c3bc2edd11dc22f \
  npx wrangler secret put SUPABASE_PUBLISHABLE_KEY   # paste the key
# 2. same for SUPABASE_URL if the project changed
# 3. prove it
curl -s https://ayonroy09-rxpad.royayon01.workers.dev/api/config
```

Check what the live site is actually serving (the usual cause of "it still
fails"): `curl -s https://ayonroy09-rxpad.royayon01.workers.dev/api/config` and
compare `key` with the dashboard. If the endpoint is missing, the deployed build
predates this fix — rebuild and redeploy the Worker (`docs/DEPLOY-CLOUDFLARE.md`).

A browser tab that was already open keeps the old key until it is reloaded.

## The APK will not install over the old one

Android refuses an update when the new APK has a lower `versionCode` or a
different signing certificate. Compare before installing:

```bash
$ANDROID_HOME/build-tools/34.0.0/apksigner verify --print-certs app-release.apk | grep SHA-256
```

`$ANDROID_HOME/build-tools/34.0.0/apksigner verify --print-certs app-release.apk | grep SHA-256`
(or `36.0.0`). Current `4.0.0` releases are signed with the permanent keystore
(`95d5da2a…32517b36`). Installing `4.0.0` over a legacy `3.0.x` build requires a
one-time uninstall first (export an encrypted `.rxbak` backup or sync before
uninstalling).

## "Invalid key" when activating

1. The device code must match the phone showing it: `RXBN-XXXX-XXXX`, eight hex
   characters.
2. The seed that signed the key must be the one whose public key is embedded in
   the APK. Compare the public key the CLI prints with
   `offline/license-public-key.ts` — they must both read
   `Q2W84KGYQ45P6CNMA6MPW7THSTBJZJX1Y5V4ECS01ETP6QE525QG`. If the seed was
   rotated, the APK must be rebuilt and reinstalled.
3. Keys signed with a throwaway test seed never verify against a production
   build; that is expected.

## Gradle release build fails on signing

`RXPAD_KEYSTORE` must be an **absolute** path, and
`RXPAD_KEYSTORE_PASSWORD` must be exported in the same shell that runs
`./gradlew`. Relative paths resolve from the `app/` module and fail.

## "Online sign-in is not configured in this build" (APK and Windows)

The bundle carries no owner-site address. Only `VITE_ONLINE_URL` is required at
build time, and it must be the site **root** (`…/auth` is accepted and stripped
— with `/auth` kept, `/api/config` and `/api/license` answered 404). With it the
app fetches the Supabase URL and publishable key from `<site>/api/config` on the
first request and caches them, so a rotated key needs no rebuild. Since 3.0.3 the
offline build also bakes both values (the URL defaults to the project, the key
comes from `VITE_SUPABASE_PUBLISHABLE_KEY`), so sign-in no longer depends on that
round trip succeeding; a fetch that fails at cold start is retried on the next
attempt instead of disabling sign-in until the app is restarted, and a stored key
that the server rejects as invalid is dropped and fetched again. Check the bundle
before packaging:

```bash
grep -c ayonroy09-rxpad.royayon01.workers.dev dist-offline/assets/main-*.js   # expected: 1
grep -c sb_publishable_ dist-offline/assets/main-*.js                        # expected: 1
```

Windows 3.0.3 is the first Windows build that carries this, because
`windows-build` now reads both values from `/api/config` and passes them to
`tools/build-windows.ts`; 3.0.2 and earlier carry the old behaviour and have to
be rebuilt from this source.

## The pad goes blank when opening New prescription

`crypto.randomUUID` does not exist in Android WebViews older than 92 or on a
plain-http page, and the editor used to call it while rendering, so the whole
screen unmounted. `src/lib/uid.ts` now falls back to `getRandomValues` and then
to Math.random; `offline/__tests__/db.test.ts` ("record ids") pins it.

## Medicine or clinic search finds nothing

The search matches the text users actually type. The offline pad matches every
word against name + specialty + address (`matchesDirectoryRow` in
`src/lib/clinic-apply.ts`); the earlier bug where "Niramoy Clinic Hospital"
matched nothing was that "hospital" was not in the searched text. A facility
whose full name fails to match means the row's name or address lacks that word. If a facility is missing entirely, it is not in
If a facility is missing entirely, it is not in
`offline/public/directory.json` — rebuild it with
`node --experimental-strip-types tools/build-directory-bundle.ts`.

## Printing a prescription produces nothing on Android

Android renders a print job from the WebView's own layout, so a WebView that was
never attached to the window prints blank pages — that was the 3.0.2 bug, and
`startPrint` in `MainActivity.java` now adds the print page behind the app view
and forces a measure/layout at A4 (794×1123 px) before handing
`createPrintDocumentAdapter` to `PrintManager`. The page is removed again when
the print job finishes. If the dialog opens but the preview is empty, check that
`attachAndLayout` still runs before `pm.print(...)`.

The app also generates the PDF in-page and saves it with `RxNative.savePdfBase64`.
That path draws the page onto a canvas, so any image it cannot read taints the
canvas: clinic artwork is served from the site, which must answer with
`Access-Control-Allow-Origin: *` (`public/_headers`), and the Supabase uploads
already do. Without the header the PDF saves without the logo instead of failing.

## GitHub Releases shows the wrong file as "Latest"

GitHub marks the newest release — or the one you designate — as *Latest*. An
older upload appeared there because it was published later. Open the wrong
release → *Edit* → tick **Set as a pre-release**, then set the correct release
as latest. Keep one release per version and bump `versionCode` each time.

## The phone says "This phone's license was revoked"

That is the intended behaviour: an admin clicked **Revoke** on the device in
*License keys*. Ask them to click **Restore** on the same row, or to **Delete**
it and issue a fresh key. The phone clears its stored key the moment it sees the
revocation, so it needs to sign in again (or take a new key) afterwards. A phone
that never connects keeps working until its key expires — revocation is enforced
online.

**If you are the owner and this happens after you issued a master key**, it was
a bug, fixed 2026-11-28: `license_status` only ever read the device row, so
revoking every old key locked your own phone even though the new active master
key covers it. The function now returns an active master key first for an admin
account. Check which row governs a device (read-only, from the Supabase SQL
editor):

```sql
select * from public.license_status('RXBN-XXXX-XXXX');
```

A fixed project returns `MASTER (any device)` with `revoked_at` null for an
admin caller. If it returns a revoked row, the migration
`20261128190000_license_master_and_delete.sql` has not been applied.

If a key was issued through the app but the row is missing from *License keys*,
the build predates `claim_license`: upgrade the website (and the APK) rather
than trying to revoke a row that was never recorded.

## A login is "Disabled" and the website or app refuses it

An admin disabled it on *Logins*. *Enable* on the same row restores it —
there is nothing to delete and no data is lost. The last active admin cannot be
disabled, and you cannot disable or demote your own login; ask another admin.

## Somebody forgot their password

Two paths, both on the website:

- **They can still sign in?** `/account` → *Change my password*. It asks for the
  current password, so a borrowed open browser is not enough.
- **They are locked out?** They tap **Forgot your password?** on the app's
  activation screen (or on `/auth`), which files a request. The admin opens
  *Logins* → the request is at the top → *Generate* → *Set password* → send it
  to them. This works with no email at all, which is why the account names are
  `<name>@rx.local`.

A password reset by an admin ends that login's other sessions; an access token
already in a browser dies within the hour.
