# Supabase: the database you own

The website and the admin pages run on one Supabase project. Owning it means the
URL, the keys, the rows and the access rules are yours — a hosting provider
cannot read or delete your prescriptions.

The project in use:

| Item | Value |
| --- | --- |
| Project ref | `thqwipkpcblhwhaimxcd` |
| URL | <https://thqwipkpcblhwhaimxcd.supabase.co> |
| Region | `ap-northeast-1` (Tokyo) |
| Client key | publishable key, safe in the browser |

The service-role key is never used by the app, the Worker or the APK. Row-level
security is the access control.

## Create the project

1. <https://supabase.com> → sign in → **New project**.
2. Name it, choose the region closest to you (`ap-southeast-1` or
   `ap-northeast-1` for Bangladesh), and set a **database password** — store it
   in your password manager, you will need it for `supabase db push`.
3. Wait for provisioning, then open **Settings → API** and copy:
   - *Project URL* → `VITE_SUPABASE_URL`
   - *Publishable key* (`sb_publishable_...`) → `VITE_SUPABASE_PUBLISHABLE_KEY`

## Apply the schema

Every table, policy, trigger and function lives in `supabase/migrations/`, in
filename order. Two ways to apply them:

**SQL editor (no CLI):** open each file in
<https://supabase.com/dashboard/project/_/sql/new> and run it, oldest first.

**CLI:**

```bash
supabase link --project-ref <project-ref>
supabase db push
```

Both are idempotent: `create table if not exists`, policy drops before creates.

## Tables

| Table | Rows here | Access |
| --- | --- | --- |
| `prescriptions` | 1 | owner (doctor) reads/writes own rows |
| `doctor_profiles` | 1 | owner, plus public read of branding fields |
| `doctor_profile_templates` | 1 | owner, plus read by the practitioner's admin |
| `medicine_catalog` | 18,240 | read for any signed-in user, write for admins |
| `provider_directory` | 8,170 | read for any signed-in user, write for admins |
| `advice_templates` | — | read for signed-in users |
| `licenses` | 5 | **admin only** (issue, list, revoke, restore); keys issued by the app are recorded here too |
| `user_roles` | 2 | read own role; `has_role(uid, 'admin')` |
| import cursors | — | admin only |

Counts read on 2026-11-27 through an admin session (`Prefer: count=exact`).
`provider_directory` holds the 3,004 bundled facilities plus 5,166 crawled
doctors.

The `licenses` table and the admin write policies come from
`20261126000000_create_licenses.sql` and `20261126120000_admin_rls_writes.sql`.

## Create your admin account

1. **Authentication → Users → Add user**: email `admin@rx.local`, set a
   password, tick *Auto Confirm User*. The website's login box maps the username
   `admin` to this address.
2. Give it the admin role (SQL editor):

```sql
insert into public.user_roles (user_id, role)
select id, 'admin'::app_role from auth.users where email = 'admin@rx.local'
on conflict do nothing;
```

Without this row the account can sign in but sees no *Data Centre* or *License
keys* page.

## Load the data

Sign in as the admin and open **Data Centre**. It shows the live counts and two
importers — *Medicines* and *Doctor & clinic directory* — each with
**Start / resume**, **Pause** and **Start over**. Imports run in batches from
the server function and remember their cursor, so a stopped import continues
where it left off instead of starting again.

The APK does not need this data: it ships its own copy in
`offline/public/*.json`. The database copy is what the website searches.

## Verify what the live database holds

Anon reads are filtered by RLS (they return `*/0` by design), so check with an
admin session:

```bash
TOK=$(curl -s -X POST "https://thqwipkpcblhwhaimxcd.supabase.co/auth/v1/token?grant_type=password" \
  -H "apikey: <publishable-key>" -H "Content-Type: application/json" \
  -d '{"email":"admin@rx.local","password":"<password>"}' | jq -r .access_token)

for t in medicine_catalog provider_directory prescriptions doctor_profiles licenses; do
  echo -n "$t: "
  curl -s -D - -o /dev/null "https://thqwipkpcblhwhaimxcd.supabase.co/rest/v1/$t?select=*&limit=0" \
    -H "apikey: <publishable-key>" -H "Authorization: Bearer $TOK" \
    -H "Prefer: count=exact" | grep -i content-range
done
```

Real counts, re-read from the database on 2026-11-27:

```
medicine_catalog            18240
provider_directory           8170
prescriptions                   1
doctor_profiles                 1
doctor_profile_templates        1
licenses                        5
user_roles                      2
password_reset_requests         0
patients                        0
```

## Applying SQL to the live database

The database host has an **IPv6-only** address and this sandbox has no IPv6 route,
so `db.<ref>.supabase.co` is unreachable. The IPv4 pooler works:

```
host=aws-0-ap-northeast-1.pooler.supabase.com port=5432
user=postgres.thqwipkpcblhwhaimxcd  dbname=postgres  sslmode=require
```

```bash
psql "host=aws-0-ap-northeast-1.pooler.supabase.com port=5432 \
  user=postgres.thqwipkpcblhwhaimxcd dbname=postgres sslmode=require" \
  -f supabase/migrations/<file>.sql
```

Applied this way: `20261127120000_device_sync.sql` and
`20261127130000_admin_user_directory_rpc.sql` on 2026-11-27, then
`20261128120000_accounts_and_license_lifecycle.sql` on 2026-11-28.

## Account and license lifecycle (2026-11-28)

`20261128120000_accounts_and_license_lifecycle.sql` adds:

| Object | What it does |
| --- | --- |
| `licenses.revoked_at`, `revoked_by`, `revoke_reason` | a key can be taken away; active keys per device are unique-ish by index |
| `license_status(_device)` | the row that governs a device (`active` / `revoked` / `expired` / `none`, never the key); for an admin an active master key wins over a revoked device row; any signed-in caller |
| `admin_delete_license(id)` | removes a license row for good; admin only (revoke stays reversible) |
| `claim_license(device, key, plan, note)` | records a key the app asked for and returns the existing active one, so self-service keys are revocable |
| `admin_license_directory()` | licenses joined with the issuing account's email, admin only |
| `admin_user_directory()` | one row per login with `active`, `last_sign_in_at`, `is_self` |
| `admin_set_user_active(email, bool)` | disable/enable; also ends sessions; self and last admin protected |
| `admin_set_user_role(email, role)` | Doctor ↔ Admin; self and last admin protected |
| `admin_sign_out_user(email)` | deletes the login's refresh tokens and sessions |
| `admin_set_password(email, password)` | unchanged rule, now also ends the target's other sessions |

`licenses` also gained an admin **UPDATE** policy so the Licenses page can
revoke and restore. Before this migration a license could only be created.
Deleting goes through `admin_delete_license(id)` (security definer, admin only)
rather than a DELETE policy, so both the website and the in-app admin use one
path (`20261128190000_license_master_and_delete.sql`).

Anonymous inserts into `password_reset_requests` stay allowed by design: the
app's “Forgot your password?” sends a request while locked out.

## Security advisor fixes (2026-11-27)

- `public.admin_user_directory` used to be a **SECURITY DEFINER view over
  `auth.users`** granted to `authenticated`. Anyone signed in could read every
  user's email and sign-in time. It is now a **SECURITY DEFINER function**
  `public.admin_user_directory()` with `set search_path = ''` that re-checks
  `has_role(auth.uid(),'admin')` on every call; `anon` has no EXECUTE at all and
  a non-admin caller gets zero rows. `src/lib/credentials.functions.ts` calls
  `rpc("admin_user_directory")`.
- Verified on the live project: view count `0`, function count `1`,
  `anon` EXECUTE `false`, `authenticated` EXECUTE `true`, anon call →
  `permission denied`, signed-in non-admin call → `0` rows.

## Backups

- Supabase dashboard → **Database → Backups** (daily on paid plans; free tier
  has none, so take your own).
- The APK exports its whole local database from *Settings → Backup*: a `.json`
  file, or an AES-GCM encrypted `.rxbak` when a passphrase is set. Store that
  file off the phone.
- `backups/prescription-import.sql` in this repository is a one-off export used
  during the migration; it is not a backup system.
