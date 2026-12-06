# Offline license keys

The app (Android & Windows) can be unlocked in two ways:

1. **Account sign-in (recommended)** — sign in once with your website account
   (admin or clinic login). The server issues and remembers a device license
   automatically (admins default to `admin` plan access; clinic accounts receive
   `clinic` plan) and pulls your doctor template + synced prescriptions.
2. **Offline license key / `.rxkey` file** — under *Set up without internet*,
   paste a key issued from `/licenses` or tap **Import .rxkey** to load a downloaded
   `.rxkey` file directly with zero manual copy-paste.

Keys are Ed25519 signatures over the device code. The app contains only the
public key (`offline/license-public-key.ts`), so it can verify a key but cannot
mint one. The seed that signs keys lives in exactly one place: the Cloudflare
Worker secret `LICENSE_SIGNING_SEED`.

## Issue a key from the website

1. On the phone, open the APK. The activation screen shows a **Device Code**
   like `RXBN-3F2A-11BC`.
2. On the website, sign in as admin and open **License keys**.
3. Paste the device code, pick a plan (`clinic` or `admin`), set an expiry date
   or tick *Lifetime*, and create the key.
4. Click **Copy key** or **Download .rxkey**, then paste or import it into the app.
   The app verifies the signature locally and opens the pad.

The key is also stored in the `licenses` table, admin-only by row-level
security, so you can look it up later. A key issued through the app (a doctor
signs in on the phone) is recorded the same way, through `claim_license()`, so
it can be revoked too.

The page works because the Worker holds the signing secret — that is the only
reason the website can sign, and why the secret must never be moved into the
browser bundle or the APK. Confirm it is set:

```bash
npx wrangler secret list --name ayonroy09-rxpad
```

```
[
  {
    "name": "LICENSE_SIGNING_SEED",
    "type": "secret_text"
  }
]
```

## Revoke, restore or delete a key

Three different things, deliberately kept apart:

| Action | What it does | Undo |
| --- | --- | --- |
| **Revoke** | Marks the key revoked with a reason. The phone locks at its next connection. | **Restore** |
| **Delete** | Removes the row for good (`admin_delete_license`). | none |
| **Master key** | A key whose device is `*` / `MASTER (any device)`. While it is active, an **admin** account is licensed on every device. | Revoke/Delete |

Open **License keys** (website) or **Admin › Licenses** (inside the app), find the
device row, click **Revoke**, type a reason (optional) and confirm. **Restore** on
a revoked row brings it back. **Delete** asks once and then removes the row
permanently; the phone simply licenses itself again on its next sign-in, unless
it was revoked.

How the state reaches the phone:

- The app asks the site for its license state when it starts with a signed-in
  owner session, and on **Settings › Check license status**.
- **Pull my data** asks first: a revoked device clears its stored key and shows
  “This phone's license was revoked…”
- A master key is read first for an admin: if the owner's master key is active, a
  revoked device row no longer locks the owner out. Revoking an old device key
  and issuing a new master key is therefore a safe sequence, in either order.
  (`license_status`, `supabase/migrations/20261128190000_license_master_and_delete.sql`.)
- The server refuses to sign or hand back a key for a revoked device
  (`POST /api/license` → 403 `{"code":"revoked"}`), so a fresh sign-in cannot
  undo a revocation for a clinic phone — the master-key rule applies to admins
  only.

Limit, by design: a key is verified offline with the embedded public key, so a
phone that never connects again keeps working until the key expires. Revocation
takes effect at the next connection. For a phone that must stop working
immediately, issue short-lived keys rather than lifetime ones.

Check a device's state without the app:

```bash
curl -s "https://ayonroy09-rxpad.royayon01.workers.dev/api/license?device=RXBN-1A2B-3C4D" \
  -H "Authorization: Bearer <a signed-in user's access token>"
```

```json
{"device":"RXBN-1A2B-3C4D","status":"revoked","plan":"clinic","expiresOn":null,"issuedAt":"2026-11-28T05:02:11.6+00:00","revokedAt":"2026-11-28T05:10:00.12+00:00","reason":"subscription ended"}
```

`status` is `active`, `revoked`, `expired` or `none`.

## Issue a key from the command line

```bash
LICENSE_SIGNING_SEED=... bun tools/license-keygen.ts RXBN-1234-ABCD 2027-12-31 clinic
```

Real output (run with a throwaway seed, so the key below is a format sample and
does not activate your build):

```
Device:   RXBN-1234-ABCD (1234ABCD)
Plan:     clinic
Expires:  2027-12-31
Key:      28TAQK-800BCG-24SB5S-7EB0AF-8VN2YZ-DV9NM4-FYC5FA-5NE8NG-C5QA71-BTG15D-PP9BYA-PED35S-VGMBVQ-M7WD2G-GAJMG3-BHNVFX-AXQA3K-9CA3JJ-E2EXER-30
(verify with public key Q2W84KGYQ45P6CNMA6MPW7THSTBJZJX1Y5V4ECS01ETP6QE525QG)
```

The last line is the check that matters: the public key printed here must equal
the one in `offline/license-public-key.ts`,
which is `Q2W84KGYQ45P6CNMA6MPW7THSTBJZJX1Y5V4ECS01ETP6QE525QG`.

Use `never` instead of a date for a lifetime key.

## Key format

- Device code: `RXBN-XXXX-XXXX`, eight hex characters (hyphens and case ignored).
- Key: 116 characters of Crockford base32 in hyphen-separated groups of six
  (the last group is two characters).
- Payload: 8-byte device id + Ed25519 signature, base32 encoded
  (`src/lib/license.ts`).
- Plans: `clinic` and `admin`; `admin` unlocks the owner tools inside the app.

## Rotating the signing key

Rotating invalidates every key already issued — do it only if the seed leaks.

```bash
bun tools/keygen.ts
```

1. Copy the new **seed** into the Worker: `npx wrangler secret put
   LICENSE_SIGNING_SEED --name ayonroy09-rxpad`, paste, enter.
2. Copy the new **public key** into `offline/license-public-key.ts` and
   `offline/license-public-key.ts`.
3. Rebuild and republish the APK with a higher `versionCode` (installed copies
   cannot be re-signed; users must install the new build over the old one).
4. Rebuild and redeploy the website so its Licenses page signs with the new
   seed.
5. Existing licenses stop verifying; reissue them.

## Testing key verification without the production seed


## How a device gets its key without typing anything

`POST /api/license` on the website (`src/routes/api/license.ts`) issues a key on
behalf of a signed-in admin:

```bash
curl -X POST https://ayonroy09-rxpad.royayon01.workers.dev/api/license \
  -H "Authorization: Bearer <admin access token>" \
  -H "Content-Type: application/json" \
  -d '{"device":"*","plan":"admin","note":"Owner master key (any device)"}'
# → {"key":"ZZZZZZ-...","device":"MASTER (any device)","plan":"admin","reused":false}
```

`device: "*"` issues the master key that activates on any device; a device code
(`A1B2C3D4`) issues one for that phone. Asking twice returns the existing row
(`reused: true`) instead of creating a duplicate. The route is admin-only and
signs with the Worker's `LICENSE_SIGNING_SEED`, so the app never holds the seed.

The app's **Pull my data** uses this: it reads the `licenses` table with the
signed-in user's token (formatted label, `MASTER (any device)`, and legacy raw
hex), keeps only rows that are **not revoked and not expired**, prefers an
active master key, and when nothing active is there it asks `/api/license` for
this device's key and activates immediately (`offline/online.ts`,
`pickLicenseRow` in `src/lib/license.ts`).
