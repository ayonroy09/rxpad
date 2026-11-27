/**
 * The one sync rule for every device and the website.
 *
 * A synced record carries three fields:
 *   client_id  — stable id chosen by whoever created it (device id or server uuid)
 *   updated_at — ISO-8601 UTC stamp of the last edit ("2026-11-27T09:15:00.000Z")
 *   deleted_at — set instead of hard-deleting (a tombstone)
 *
 * Rule, per client_id:
 *   1. only on the device            -> push
 *   2. only on the server            -> pull
 *   3. both, different stamps        -> the newer stamp wins
 *   4. both, same stamp              -> the server copy wins
 *   5. both, same stamp, one deleted -> the deleted copy wins
 *
 * ISO-8601 UTC strings sort correctly as plain text, so no date parsing is
 * needed. The rule is pure: no network, no storage, no clock. Callers read both
 * sides, ask this function what to move, then write the pushed and pulled lists.
 */

export interface SyncRecord {
  client_id: string;
  updated_at: string;
  deleted_at?: string | null;
}

export type SyncDirection = "push" | "pull" | "same";

export interface SyncPlan<T extends SyncRecord> {
  /** Records the server must store (the device's copy is newer or brand new). */
  push: T[];
  /** Records the device must store (the server's copy is newer or brand new). */
  pull: T[];
  /** Winning copy of every client_id seen on either side. */
  merged: T[];
}

const isDeleted = (r: SyncRecord) => Boolean(r.deleted_at);

/** Which side holds the winning copy of one client_id. */
export function decide(local: SyncRecord, remote: SyncRecord): SyncDirection {
  const localWins = isDeleted(local) && !isDeleted(remote);
  const remoteWins = isDeleted(remote) && !isDeleted(local);
  if (localWins !== remoteWins) return localWins ? "push" : "pull";
  if (local.updated_at > remote.updated_at) return "push";
  if (local.updated_at < remote.updated_at) return "pull";
  return "same";
}

/** Plan a whole table in one call. Inputs are not modified. */
export function planSync<T extends SyncRecord>(local: T[], remote: T[]): SyncPlan<T> {
  const localById = new Map(local.map((r) => [r.client_id, r]));
  const remoteById = new Map(remote.map((r) => [r.client_id, r]));
  const push: T[] = [];
  const pull: T[] = [];
  const merged: T[] = [];

  for (const [id, localRow] of localById) {
    const remoteRow = remoteById.get(id);
    if (!remoteRow) {
      push.push(localRow);
      merged.push(localRow);
      continue;
    }
    const winner = decide(localRow, remoteRow);
    if (winner === "push") push.push(localRow);
    if (winner === "pull") pull.push(remoteRow);
    merged.push(winner === "pull" ? remoteRow : localRow);
  }
  for (const [id, remoteRow] of remoteById) {
    if (localById.has(id)) continue;
    pull.push(remoteRow);
    merged.push(remoteRow);
  }
  return { push, pull, merged };
}

/** Tombstones older than this are safe to forget on the device. */
export const TOMBSTONE_MAX_AGE_DAYS = 90;

/** Drops device tombstones that every other copy already knows about. */
export function pruneTombstones<T extends SyncRecord>(
  tombstones: T[],
  now: Date = new Date(),
): T[] {
  const cutoff = now.getTime() - TOMBSTONE_MAX_AGE_DAYS * 24 * 60 * 60 * 1000;
  return tombstones.filter((t) => {
    const at = Date.parse(t.deleted_at ?? t.updated_at);
    return Number.isNaN(at) || at >= cutoff;
  });
}
