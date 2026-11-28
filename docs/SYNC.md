# Sync: one account, many devices

This page is the complete description of how prescriptions and patients move
between the Android app and the website. It is written so that a person or an AI
agent can pick it up and extend it without reading the rest of the codebase.

## The whole idea in five lines

1. Every row has a `client_id` (stable key), `updated_at` (ISO-8601 UTC) and
   `deleted_at` (a tombstone instead of a hard delete).
2. The device reads its local rows, the app reads the server rows for the signed-in
   account, and **one function** decides what moves: `planSync` in
   `src/lib/sync.ts`.
3. Newer `updated_at` wins; on an exact tie the server wins; a delete beats an
   edit with the same stamp.
4. Both sides are then written: `push` rows go up, `pull` rows come down.
5. Nothing is ever hard-deleted, so a delete on the phone reaches the website and
   the other devices.

The rule lives in exactly one file (`src/lib/sync.ts`). Clients never re-implement
it; they only read, call `planSync`, and write.

## Files

| File | Job |
| --- | --- |
| `src/lib/sync.ts` | The rule. Pure functions, no network, no storage. `decide`, `planSync`, `pruneTombstones`. |
| `src/lib/__tests__/sync.test.ts` | Tests for every case of the rule. Run: `bun test src/lib/__tests__/sync.test.ts`. |
| `supabase/migrations/20261127120000_device_sync.sql` | `prescriptions.client_id/deleted_at/client_payload`, `patients` table, indexes, trigger, RLS. |
| `offline/sync.ts` | Android app client: read IndexedDB + REST, `planSync`, upsert up, put/delete down. |
| `offline/online.ts` | `restCall(session, table, query, init)` — the REST helper `sync.ts` uses with the owner's token. |
| `offline/App.tsx` | Calls `syncAll()` right after a successful owner pull; records a tombstone on delete. |

## Database

`prescriptions` (existing table) gained:

| Column | Meaning |
| --- | --- |
| `client_id text not null` | Stable key. Website rows get `id::text` from a `BEFORE INSERT` trigger, device rows send their own local id. |
| `deleted_at timestamptz` | Tombstone. `null` = live. |
| `client_payload jsonb` | The device's exact local record, so a round trip restores device-only fields (for example `branding_snapshot`). |

- Unique index `prescriptions_user_client_id_key (user_id, client_id)` — this is
  what makes "upsert" one request instead of a select-then-insert race.
- Index `(user_id, updated_at)` for the pull query.

`patients` (new table): `id uuid`, `user_id uuid`, `client_id text`, `name`,
`age`, `sex`, `mobile`, `address`, `created_at`, `updated_at`, `deleted_at`;
unique `(user_id, client_id)`, `touch_updated_at` trigger, RLS
`auth.uid() = user_id` for select/insert/update/delete.

### Applied to the live project

Applied on 2026-11-27 through the IPv4 pooler
(`aws-0-ap-northeast-1.pooler.supabase.com`; the direct `db.<ref>` host is
IPv6-only and this sandbox has no IPv6 route). The file is idempotent
(`IF NOT EXISTS`, `DROP … IF EXISTS`), so re-running is safe:

```bash
psql "host=aws-0-ap-northeast-1.pooler.supabase.com port=5432 \
  user=postgres.thqwipkpcblhwhaimxcd dbname=postgres sslmode=require" \
  -f supabase/migrations/20261127120000_device_sync.sql
```

Confirmed live afterwards: `prescriptions` has `client_id`, `deleted_at`,
`client_payload`, `updated_at`; `patients` exists with `client_id` and
`deleted_at`; `prescriptions_user_client_id_key` and
`patients_user_client_id_key` exist; RLS is on `patients`.

Verify with:

```sql
select column_name from information_schema.columns
where table_name = 'prescriptions' and column_name in ('client_id','deleted_at','client_payload');
select count(*) from pg_indexes where indexname = 'prescriptions_user_client_id_key';
select relrowsecurity from pg_class where relname = 'patients';
```

If the migration is ever missing, the app shows `data sync failed: …` in the pull
line and the website still works (delete falls back to a hard delete).

## The app side (`offline/sync.ts`)

Per table, the sequence is:

```
local rows  + local tombstones      (IndexedDB: prescriptions / patients, kv)
server rows (REST, paged 500)       GET /rest/v1/<table>?select=…&user_id=eq.<uid>
plan = planSync(deviceRecords, serverRecords)
if plan.push.length  -> POST /rest/v1/<table>?on_conflict=user_id,client_id
                         Prefer: resolution=merge-duplicates,return=minimal
for row in plan.pull -> tombstone ? delete local : put local row
prune tombstones older than 90 days
```

Storage details:

- Tombstones are kept in the `kv` table under `sync.deleted.prescriptions` and
  `sync.deleted.patients` as `{ [client_id]: isoStamp }`.
- A device row becomes `client_id = local id`, so editing the same prescription
  twice upserts the same server row.
- A pulled server row is stored with `id = client_id`, so the next sync matches
  it exactly.
- Server columns win over `client_payload` on pull, so an edit made on the
  website is not overwritten by the device's older payload.

When it runs: after a successful owner sign-in/pull (`pull()` in `offline/App.tsx`),
and the result is shown in the pull toast, for example
`Prescriptions and clinic details pulled · Synced 3 up, 1 down prescriptions`.
Sync failures never block sign-in; they appear as `data sync failed: <reason>`.

## Adding another synced table — the recipe

1. Add the three columns to the table (`client_id`, `updated_at`, `deleted_at`),
   the unique index on `(user_id, client_id)`, the `set_client_id` trigger copied
   from `prescriptions`, and RLS `auth.uid() = user_id`.
2. In `offline/sync.ts`, copy `syncPrescriptions` and change three functions:
   `xxxRecord` (local → `SyncRecord`), `xxxToRemote` (local → REST body) and
   `xxxFromRemote` (REST row → local).
3. Register the tombstone key in `KV_DELETED_*` and call `markXxxDeleted()` on the
   app's delete path.
4. Add the new table to `syncAll()` and `describeSync()`.
5. Nothing in `src/lib/sync.ts` changes — the rule is already general.

## Tests

| Check | Command | Covers |
| --- | --- | --- |
| Rule | `bun test src/lib/__tests__/sync.test.ts` | push/pull/newer/tie/delete-wins/tombstone pruning |
| Types | `bunx tsc --noEmit` | clients and rule against the shared types |
| Migration | `psql … -f supabase/migrations/20261127120000_device_sync.sql` | valid SQL; upsert on `(user_id, client_id)` updates instead of duplicating; website insert gets `client_id = id`; tombstone update; `patients` unique key and RLS |

Migration check, run against a local Postgres 18 replica:

```bash
mlai-service start postgres
psql -h localhost -U ubuntu -d app -f supabase/migrations/20261127120000_device_sync.sql
```

## Not in this phase

- `v2/` is obsolete: only the helpers its unit tests cover (license, sheets, online-license) remain, and their tests still pass; the shipped APK is built from `offline/`.
- Visits are not a separate table yet; they travel inside `client_payload`.
- A username cannot be changed; the login id is `<name>@rx.local`.
- Photos/attachments are not synced.
