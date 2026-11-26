# Offline license keys

The APK can be used in two ways:

1. **License key** — the clinic types the key shown on the activation screen.
   No network, no account. This is what a customer gets.
2. **Owner sign-in** — "Owner: sign in online" on the same screen opens the
   website and uses your admin account. This is your master mode.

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
4. Type the key into the app. The app stores the license locally and opens the pad.

The key is also stored in the `licenses` table, admin-only by row-level
security, so you can look it up later.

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
the one in `offline/license-public-key.ts` and `v2/src/license-public-key.ts`,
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
   `v2/src/license-public-key.ts`.
3. Rebuild and republish the APK with a higher `versionCode` (installed copies
   cannot be re-signed; users must install the new build over the old one).
4. Rebuild and redeploy the website so its Licenses page signs with the new
   seed.
5. Existing licenses stop verifying; reissue them.

## Testing key verification without the production seed

`v2/src/__tests__/license.test.ts` signs and verifies with its own throwaway
keypair, so `bun test src` in `v2/` never touches the real seed (13 tests pass).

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
hex), and when no row matches it asks `/api/license` for this device's key and
activates immediately (`offline/online.ts`).
