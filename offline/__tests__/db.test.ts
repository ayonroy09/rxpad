import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import "./fake-idb-setup";
// Dexie snapshots the IndexedDB handle when its module evaluates, so the db
// module must load only after the fake IndexedDB is installed.
const { loadBundledDirectory, db } = await import("../db");

// Browsers resolve fetch("./directory.json") against the page URL; Bun's fetch
// only takes absolute URLs, so serve the same bundled file from disk.
const globalFetch = globalThis.fetch;
globalThis.fetch = ((input: RequestInfo | URL) =>
  input === "./directory.json"
    ? Promise.resolve(new Response(readFileSync("offline/public/directory.json")))
    : globalFetch(input)) as typeof fetch;

describe("loadBundledDirectory", () => {
  test("loads the real bundled pack into IndexedDB", async () => {
    const count = await loadBundledDirectory();
    expect(count).toBe(3004);
    expect(await db.directory.count()).toBe(3004);
    const first = await db.directory.orderBy("id").first();
    expect(first?.name.length ?? 0).toBeGreaterThan(0);
  });

  test("is idempotent: a second load does not duplicate rows", async () => {
    await loadBundledDirectory();
    expect(await db.directory.count()).toBe(3004);
  });
});
