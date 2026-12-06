# The website

The online app in `src/` is the doctor's back office: sign in, write and print
prescriptions, keep patient history, and — as the owner — see the data centre
and issue offline activation keys. It is a TanStack Start (React 19) app backed
by Supabase, deployed as a Cloudflare Worker.

Live instance: <https://ayonroy09-rxpad.royayon01.workers.dev>

## Run it locally

```bash
npm ci
cp .env.example .env
```

Fill two values in `.env` from your Supabase project (Settings → API):

```bash
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Then:

```bash
npm run dev
```

Real output:

```
  VITE v8.0.16  ready in 2056 ms
  ➜  Local:   http://localhost:8080/
```

Without `.env` the app starts and then throws `[Supabase] Missing Supabase
environment variables` — see [TROUBLESHOOTING.md](TROUBLESHOOTING.md).

## Sign in

The login form takes a **username**, not an email: it maps `admin` to
`admin@rx.local` (`src/routes/auth.tsx`). Use the password set for that account
in Supabase (see [SUPABASE.md](SUPABASE.md) for creating it).

Roles come from the `user_roles` table through the `has_role` SQL function.
Only `admin` accounts see *Data Centre*, *License keys* and *Logins*.

## Pages

| Route | What it does |
| --- | --- |
| `/` | prescription list, search, patient history |
| `/new` | the pad: patient, medicines with autocomplete, advice, printing |
| `/p/<id>` | one saved prescription, view, print, PDF |
| `/admin` | *Data Centre*: counts and the importers for medicines and facilities |
| `/licenses` | *License keys*: issue, copy, download `.rxkey` files, revoke and restore offline activation keys |
| `/credentials` | *Logins*: create accounts, reset passwords, disable, change role, sign out, answer reset requests |
| `/account` | *My account*: change your own password (proves the current one), sign out of every device |
| `/settings` | chamber type (`clinic` vs `personal`), 5 pad designs, doctor description (EN/BN), generic & manufacturer ON/OFF toggle, Bangla fields, profile templates |

### Accounts, passwords and revocation

Everything about a login is on one page, **Logins** (`/credentials`):

- **Create:** type the person's name — a username and a strong password are
  suggested; pick the role and *Create login*. The pair is shown once, with
  *Copy both*. Usernames are stored as `<name>@rx.local`; there is no email step.
- **Reset:** *Reset password* on the row generates a new password, saves it and
  shows it with *Copy*. *Set a password directly* at the bottom does the same
  with a password you choose. A reset ends that login's other sessions.
- **Disable / Enable:** stops the login immediately and signs it out everywhere;
  the website and the app both refuse it. You cannot disable yourself, and the
  last active admin cannot be disabled.
- **Role:** Doctor ↔ Admin. You cannot change your own role; the last admin
  keeps admin.
- **Sign out:** ends every session for that login. An access token already in a
  browser dies within the hour.
- **Reset requests:** a doctor taps *Forgot your password?* on the app's
  activation screen (or `/auth` on the website). The request appears at the top
  of *Logins* with its message; generate a password, *Set password*, and send it
  to them. *Dismiss* closes it. Recently handled requests stay listed.

A signed-in person changes their own password at `/account`: it asks for the
current password first, then sets the new one, and offers *Sign out of all
devices*. This is the same password the app uses.

Revoking a phone is on **License keys** — see [LICENSES.md](LICENSES.md).

### Settings: profiles and the doctor directory

`/settings` keeps one doctor+clinic template per saved profile. Two buttons sit
under the profile list:

- **Add profile (copy of current)** — duplicates the active profile, useful for a
  second chamber that differs only in address or time.
- **Add blank profile** — starts from an empty profile (`blankProfile()` in
  `src/lib/profile-templates.ts`): no name, degrees, chamber or Bangla text, so a
  new doctor or clinic is typed from scratch instead of editing over the old one.

The directory search above the form (`ProviderDirectorySearch`) looks up the
shared doctor / facility directory. Picking a result shows a review card; **Apply
to pad** writes it into the open profile and then closes the card and the result
list, leaving the cursor back in the search box (Escape also closes it).

English fields are taken from the directory row. The Bangla fields are filled by
`bengaliFieldsForDoctor()` (`src/lib/bengali-apply.ts`): the directory's own
Bengali when the source row has it, otherwise the transliteration of the new
English text (`src/lib/bengali-translit.ts`), otherwise the value already in the
profile. Applying a different doctor therefore replaces the old Bangla rather
than leaving the previous doctor's name in place; English text is never written
into a Bangla field.

## How data access works

- The browser only ever holds the **publishable** key. Row-level security in the
  database decides what that key can read and write.
- The `licenses` table and the import cursors are admin-only, enforced by RLS
  policies in `supabase/migrations/` — not by hiding buttons.
- License **signing** happens server-side in the Worker
  (`src/lib/license.functions.ts`) and needs the `LICENSE_SIGNING_SEED` secret,
  which is set on the deployed Worker (checked with
  `npx wrangler secret list --name ayonroy09-rxpad`):

  ```json
  [
    {
      "name": "LICENSE_SIGNING_SEED",
      "type": "secret_text"
    }
  ]
  ```

## Check the deployment is healthy

The live bundle carries the project it was built against:

```bash
curl -s https://ayonroy09-rxpad.royayon01.workers.dev/ -o /tmp/rx.html -w "%{http_code}\n"
grep -o "assets/index-[^\"]*\.js" /tmp/rx.html | head -1
```

Then confirm a real admin session against that database:

```bash
TOK=$(curl -s -X POST "https://<project-ref>.supabase.co/auth/v1/token?grant_type=password" \
  -H "apikey: sb_publishable_..." -H "Content-Type: application/json" \
  -d '{"email":"admin@rx.local","password":"<password>"}' | jq -r .access_token)
curl -s -D - -o /dev/null "https://<project-ref>.supabase.co/rest/v1/medicine_catalog?select=*&limit=0" \
  -H "apikey: sb_publishable_..." -H "Authorization: Bearer $TOK" -H "Prefer: count=exact" | grep -i content-range
```

The count is what the Data Centre page should show.

## Deploy

See [DEPLOY-CLOUDFLARE.md](DEPLOY-CLOUDFLARE.md).

> **Bangla is never machine-written.** Applying a directory doctor writes only the Bangla the directory holds (`src/lib/bengali-apply.ts`); a field with no directory Bangla is cleared for the doctor's identity fields so the previous doctor's text cannot survive. The old phonetic generator (`bengali-profile.functions.ts`) produced text like "ইনতেরভেনতিোনাল পাইন" and is no longer called.
