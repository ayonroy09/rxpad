import { describe, expect, test } from "vitest";
import { openSite } from "../native";
import { readFileSync } from "node:fs";
import "./fake-idb-setup";
// Dexie snapshots the IndexedDB handle when its module evaluates, so the db
// module must load only after the fake IndexedDB is installed.
const { loadBundledDirectory, db, setKv } = await import("../db");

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

describe("openSite (owner website viewer)", () => {
  const w = globalThis as unknown as { window?: unknown };
  const original = w.window;
  const restore = () => {
    if (original === undefined) delete w.window;
    else w.window = original;
  };

  test("routes through the Android bridge — opens in an in-app dialog, not the browser", () => {
    const calls: string[] = [];
    w.window = {
      RxNative: { showSite: (url: string) => void calls.push(`bridge:${url}`) },
      open: () => {
        throw new Error("window.open used despite the bridge being present");
      },
    };
    try {
      openSite("https://example.com/auth");
      expect(calls).toEqual(["bridge:https://example.com/auth"]);
    } finally {
      restore();
    }
  });

  test("falls back to window.open outside Android", () => {
    const calls: string[] = [];
    w.window = {
      open: (url: string) => {
        calls.push(url);
        return {};
      },
    };
    try {
      openSite("https://example.com/auth");
      expect(calls).toEqual(["https://example.com/auth"]);
    } finally {
      restore();
    }
  });
});

describe("owner sign-in and data pull (offline/online.ts)", () => {
  const w = globalThis as unknown as { window?: unknown };
  const original = w.window;
  const restore = () => {
    if (original === undefined) delete w.window;
    else w.window = original;
  };
  // The module reads config at import time; set it before the first import.
  (globalThis as unknown as { __rxpadTestEnv?: Record<string, string> }).__rxpadTestEnv = {
    VITE_SUPABASE_URL: "https://test-project.supabase.co",
    VITE_SUPABASE_PUBLISHABLE_KEY: "test-anon-key",
    VITE_ONLINE_URL: "https://rxpad.test",
  };
  const SESSION = {
    access_token: "at",
    refresh_token: "rt",
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user_id: "u-1",
    email: "admin@rx.local",
  };
  let authBody: string | undefined;
  const originalFetch = globalThis.fetch;

  const fakeFetch = (status: number, payload: unknown) =>
    (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/auth/v1/token")) {
        authBody = init?.body as string;
        return new Response(JSON.stringify(payload), { status });
      }
      if (url.includes("/rest/v1/")) {
        const table = url.split("/rest/v1/")[1].split("?")[0];
        return new Response(JSON.stringify((payload as Record<string, unknown>)[table] ?? []), {
          status: 200,
        });
      }
      return new Response("{}", { status: 404 });
    }) as typeof fetch;

  test("sign-in posts username@rx.local as the grant and stores the session", async () => {
    const { ownerSignIn, getOwnerSession } = await import("../online");
    w.window = {};
    globalThis.fetch = fakeFetch(200, {
      access_token: "at",
      refresh_token: "rt",
      expires_in: 3600,
      user: { id: "u-1", email: "admin@rx.local" },
    });
    try {
      const s = await ownerSignIn("Admin", "pw");
      expect(JSON.parse(authBody ?? "{}").email).toBe("admin@rx.local");
      expect(s.user_id).toBe("u-1");
      expect((await getOwnerSession())?.access_token).toBe("at");
    } finally {
      globalThis.fetch = originalFetch;
      restore();
    }
  });

  test("wrong credentials surface a readable error, not a raw 400", async () => {
    const { ownerSignIn } = await import("../online");
    w.window = {};
    globalThis.fetch = fakeFetch(400, {
      error_description: "Invalid login credentials",
    });
    try {
      let message = "";
      try {
        await ownerSignIn("admin", "wrong");
      } catch (e) {
        message = e instanceof Error ? e.message : "";
      }
      expect(message).toBe("Wrong username or password");
    } finally {
      globalThis.fetch = originalFetch;
      restore();
    }
  });

  test("pull activates the device key and merges the remote profile over the local one", async () => {
    const { pullOwnerData } = await import("../online");
    const { getKv } = await import("../db");
    w.window = {};
    globalThis.fetch = fakeFetch(200, {
      licenses: [{ license_key: "RXBN-TEST-KEY-0001", plan: "admin" }],
      doctor_profiles: [{ name_en: "Dr Remote", degrees_en: "MBBS", watermark_url: "w.png" }],
    });
    await setKv("doctor", { name_en: "Dr Local", hospital_en: "Niramoy Clinic" } as never);
    const activated: Array<[string, string]> = [];
    try {
      // fakeFetch here returns REST data for every URL; seed the session directly.
      await setKv("owner-session", {
        access_token: "at",
        refresh_token: "rt",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user_id: "u-1",
        email: "admin@rx.local",
      });
      const r = await pullOwnerData("A1B2C3D4", async (device, key) => {
        activated.push([device, key]);
      });
      expect(activated).toEqual([["A1B2C3D4", "RXBN-TEST-KEY-0001"]]);
      expect(r.activated).toBe(true);
      expect(r.profile).toBe(true);
      const saved = await getKv<Record<string, unknown>>("doctor");
      // server fields win, local-only fields survive the merge
      expect(saved?.name_en).toBe("Dr Remote");
      expect(saved?.hospital_en).toBe("Niramoy Clinic");
      expect(saved?.watermark_url).toBe("w.png");
    } finally {
      globalThis.fetch = originalFetch;
      restore();
    }
  });

  test("pull matches the stored device_code label (formatted + master), not raw hex", async () => {
    const { pullOwnerData } = await import("../online");
    w.window = {};
    let licensesUrl = "";
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/rest/v1/licenses")) {
        licensesUrl = url;
        return new Response(JSON.stringify([{ license_key: "RXBN-MASTER-KEY", plan: "admin" }]), {
          status: 200,
        });
      }
      if (url.includes("/rest/v1/doctor_profiles")) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    }) as typeof fetch;
    try {
      await setKv("owner-session", { ...SESSION });
      const r = await pullOwnerData("A1B2C3D4", async () => {});
      expect(r.activated).toBe(true);
      // issueLicense stores the formatted label and the master label; the raw
      // hex device id matches no row, so the query must ask for both labels.
      const q = decodeURIComponent(licensesUrl);
      expect(q).toContain("device_code.eq.RXBN-A1B2-C3D4");
      expect(q).toContain("device_code.eq.MASTER (any device)");
      // older rows stored the raw hex, so the lookup must cover that too
      expect(q).toContain("device_code.eq.A1B2C3D4");
    } finally {
      globalThis.fetch = originalFetch;
      restore();
    }
  });

  test("a bad license key does not block the profile pull", async () => {
    const { pullOwnerData } = await import("../online");
    w.window = {};
    globalThis.fetch = fakeFetch(200, {
      licenses: [{ license_key: "RXBN-OLD-EXPIRED", plan: "clinic" }],
      doctor_profiles: [{ name_en: "Dr Remote" }],
    });
    try {
      await setKv("owner-session", {
        access_token: "at",
        refresh_token: "rt",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user_id: "u-1",
        email: "admin@rx.local",
      });
      const r = await pullOwnerData("A1B2C3D4", async () => {
        throw new Error("Invalid key");
      });
      expect(r.activated).toBe(false);
      expect(r.profile).toBe(true);
    } finally {
      globalThis.fetch = originalFetch;
      restore();
    }
  });

  test("pull asks the website to issue this device's key when the server has none", async () => {
    const { pullOwnerData } = await import("../online");
    w.window = {};
    const bodies: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/rest/v1/licenses")) return new Response("[]", { status: 200 });
      if (url.includes("/rest/v1/doctor_profiles")) return new Response("[]", { status: 200 });
      if (url === "https://rxpad.test/api/license") {
        bodies.push(String(init?.body ?? ""));
        return new Response(
          JSON.stringify({ key: "RXBN-ISSUED-KEY", plan: "clinic", device: "RXBN-A1B2-C3D4" }),
          { status: 201 },
        );
      }
      return new Response("{}", { status: 404 });
    }) as typeof fetch;
    try {
      await setKv("owner-session", { ...SESSION });
      const activated: Array<[string, string]> = [];
      const r = await pullOwnerData("A1B2C3D4", async (d, k) => {
        activated.push([d, k]);
      });
      // Sign-in is the authorization: no key on the server means ask the site
      // for one, not leave the app unlicensed.
      expect(JSON.parse(bodies[0] ?? "{}")).toMatchObject({ device: "A1B2C3D4" });
      expect(activated).toEqual([["A1B2C3D4", "RXBN-ISSUED-KEY"]]);
      expect(r.activated).toBe(true);
    } finally {
      globalThis.fetch = originalFetch;
      restore();
    }
  });
});

describe("record ids", () => {
  // Old Android WebViews and plain-http pages have no crypto.randomUUID; the
  // editor used to throw "crypto.randomUUID is not a function" and render
  // nothing at all.
  test("uid survives a WebView without randomUUID", async () => {
    const { uid } = await import("@/lib/uid");
    const real = globalThis.crypto;
    const stub = {
      getRandomValues: real.getRandomValues.bind(real),
    } as unknown as Crypto;
    Object.defineProperty(globalThis, "crypto", { value: stub, configurable: true });
    try {
      const id = uid();
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      expect(uid()).not.toBe(id);
    } finally {
      Object.defineProperty(globalThis, "crypto", { value: real, configurable: true });
    }
  });

  test("uid falls back to a random string when crypto is absent", async () => {
    const { uid } = await import("@/lib/uid");
    const real = globalThis.crypto;
    Object.defineProperty(globalThis, "crypto", { value: undefined, configurable: true });
    try {
      const id = uid();
      expect(id.length).toBeGreaterThan(8);
      expect(uid()).not.toBe(id);
    } finally {
      Object.defineProperty(globalThis, "crypto", { value: real, configurable: true });
    }
  });
});
