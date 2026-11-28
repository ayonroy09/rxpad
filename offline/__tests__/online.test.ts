import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import "./fake-idb-setup";
import { onlineBaseUrl, onlineSignInUrl } from "../online-url";

// The online module reads its configuration at import time, so the test build
// settings must exist before the module loads.
const testEnv = globalThis as unknown as { __rxpadTestEnv?: Record<string, string> };
testEnv.__rxpadTestEnv = {
  VITE_SUPABASE_URL: "https://example.supabase.co",
  VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
  VITE_ONLINE_URL: "https://rxpad.example.com",
};

const { setKv, getKv } = await import("../db");
const { licenseStatus, requestPasswordReset, LICENSE_REVOKED_MESSAGE } = await import("../online");

type Call = { url: string; init?: RequestInit; body?: unknown };
let calls: Call[] = [];
let respond: (call: Call) => Response | Promise<Response>;

const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const call: Call = {
    url: String(input),
    init,
    body: init?.body ? JSON.parse(String(init.body)) : undefined,
  };
  calls.push(call);
  return respond(call);
}) as typeof fetch;

afterAll(() => {
  globalThis.fetch = realFetch;
});

const session = {
  access_token: "access-token",
  refresh_token: "refresh-token",
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user_id: "user-1",
  email: "abid@rx.local",
};

beforeEach(async () => {
  calls = [];
  respond = () => new Response("{}", { status: 200 });
  await setKv("owner-session", session);
});

describe("licenseStatus", () => {
  test("asks the website about the device with the owner's token", async () => {
    respond = () =>
      Response.json({
        device: "RXBN-1A2B-3C4D",
        status: "revoked",
        plan: "clinic",
        revokedAt: "2026-11-28T09:00:00Z",
        reason: "subscription ended",
      });
    const state = await licenseStatus("RXBN-1A2B-3C4D");
    expect(state?.status).toBe("revoked");
    expect(state?.reason).toBe("subscription ended");
    expect(calls[0].url).toEndWith("/api/license?device=RXBN-1A2B-3C4D");
    const headers = calls[0].init?.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer access-token");
  });

  test("returns null instead of throwing when the site is unreachable", async () => {
    respond = () => {
      throw new TypeError("Failed to fetch");
    };
    expect(await licenseStatus("RXBN-1A2B-3C4D")).toBeNull();
  });

  test("returns null when nobody is signed in", async () => {
    await setKv("owner-session", null);
    expect(await licenseStatus("RXBN-1A2B-3C4D")).toBeNull();
    expect(calls).toHaveLength(0);
  });
});

describe("requestPasswordReset", () => {
  test("files a request with anon rights and the rx.local email", async () => {
    respond = () => new Response(null, { status: 201 });
    await requestPasswordReset("  Dr.Karim ", "Karim's phone");
    expect(calls[0].url).toEndWith("/rest/v1/password_reset_requests");
    expect(calls[0].body).toEqual({
      request_email: "dr.karim@rx.local",
      message: "Karim's phone",
      device_code: null,
    });
    const headers = calls[0].init?.headers as Record<string, string>;
    expect(headers.apikey).toBeTruthy();
    expect(headers.Authorization).toBeUndefined();
    expect(await getKv("owner-session")).toBeTruthy();
  });

  test("explains an offline phone instead of a raw fetch error", async () => {
    respond = () => {
      throw new TypeError("Failed to fetch");
    };
    await expect(requestPasswordReset("dr.karim", "")).rejects.toThrow(/No internet/);
  });

  test("rejects an empty username before any request", async () => {
    await expect(requestPasswordReset("   ", "")).rejects.toThrow(/username/i);
    expect(calls).toHaveLength(0);
  });
});

test("the revoked message tells the doctor what to do", () => {
  expect(LICENSE_REVOKED_MESSAGE).toMatch(/revoked by the administrator/);
  expect(LICENSE_REVOKED_MESSAGE).toMatch(/restore/);
});

describe("the owner site address", () => {
  test("a sign-in URL baked by an older build still reaches the licence API", () => {
    const base = onlineBaseUrl("https://rxpad.example.com/auth/");
    expect(base).toBe("https://rxpad.example.com");
    expect(`${base}/api/license`).toBe("https://rxpad.example.com/api/license");
  });

  test("the in-app viewer opens the sign-in page", () => {
    expect(onlineSignInUrl(onlineBaseUrl("https://rxpad.example.com/auth"))).toBe(
      "https://rxpad.example.com/auth",
    );
    expect(onlineSignInUrl("")).toBe("");
  });
});
