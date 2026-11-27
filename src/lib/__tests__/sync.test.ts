import { describe, expect, test } from "bun:test";
import { decide, planSync, pruneTombstones, type SyncRecord } from "../sync";

const rec = (client_id: string, updated_at: string, deleted_at?: string): SyncRecord => ({
  client_id,
  updated_at,
  ...(deleted_at ? { deleted_at } : {}),
});

describe("decide", () => {
  test("newer local copy pushes", () => {
    expect(decide(rec("a", "2026-11-27T10:00:00.000Z"), rec("a", "2026-11-27T09:00:00.000Z"))).toBe(
      "push",
    );
  });
  test("newer server copy pulls", () => {
    expect(decide(rec("a", "2026-11-27T09:00:00.000Z"), rec("a", "2026-11-27T10:00:00.000Z"))).toBe(
      "pull",
    );
  });
  test("equal stamps let the server win", () => {
    expect(decide(rec("a", "2026-11-27T10:00:00.000Z"), rec("a", "2026-11-27T10:00:00.000Z"))).toBe(
      "same",
    );
  });
  test("a delete beats an edit with the same stamp", () => {
    const stamp = "2026-11-27T10:00:00.000Z";
    expect(decide(rec("a", stamp, stamp), rec("a", stamp))).toBe("push");
    expect(decide(rec("a", stamp), rec("a", stamp, stamp))).toBe("pull");
  });
});

describe("planSync", () => {
  test("splits new records into push and pull", () => {
    const plan = planSync(
      [rec("local-only", "2026-11-27T10:00:00.000Z")],
      [rec("server-only", "2026-11-27T10:00:00.000Z")],
    );
    expect(plan.push.map((r) => r.client_id)).toEqual(["local-only"]);
    expect(plan.pull.map((r) => r.client_id)).toEqual(["server-only"]);
    expect(plan.merged).toHaveLength(2);
  });

  test("moves nothing when both sides agree", () => {
    const row = rec("a", "2026-11-27T10:00:00.000Z");
    const plan = planSync([row], [row]);
    expect(plan.push).toEqual([]);
    expect(plan.pull).toEqual([]);
    expect(plan.merged).toEqual([row]);
  });

  test("the newer edit wins whichever side it is on", () => {
    const plan = planSync(
      [rec("a", "2026-11-27T09:00:00.000Z"), rec("b", "2026-11-27T11:00:00.000Z")],
      [rec("a", "2026-11-27T10:00:00.000Z"), rec("b", "2026-11-27T10:00:00.000Z")],
    );
    expect(plan.push.map((r) => r.client_id)).toEqual(["b"]);
    expect(plan.pull.map((r) => r.client_id)).toEqual(["a"]);
  });

  test("a pulled tombstone is in the pull list", () => {
    const stamp = "2026-11-27T10:00:00.000Z";
    const plan = planSync([rec("a", stamp)], [rec("a", stamp, stamp)]);
    expect(plan.pull).toHaveLength(1);
    expect(plan.pull[0].deleted_at).toBe(stamp);
  });
});

describe("pruneTombstones", () => {
  test("drops tombstones older than 90 days and keeps recent ones", () => {
    const now = new Date("2026-11-27T00:00:00.000Z");
    const kept = pruneTombstones(
      [
        rec("old", "2026-05-01T00:00:00.000Z", "2026-05-01T00:00:00.000Z"),
        rec("new", "2026-11-20T00:00:00.000Z", "2026-11-20T00:00:00.000Z"),
      ],
      now,
    );
    expect(kept.map((r) => r.client_id)).toEqual(["new"]);
  });
});
