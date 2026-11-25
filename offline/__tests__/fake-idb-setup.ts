import "fake-indexeddb/auto";
// Dexie probes `self.indexedDB`; under `bun test` `self` exists but lacks the
// fake IndexedDB globals, so point it at globalThis unconditionally.
(globalThis as unknown as { self: unknown }).self = globalThis;
