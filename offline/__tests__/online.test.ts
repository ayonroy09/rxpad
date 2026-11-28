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
const { licenseStatus, requestPasswordReset, LICENSE_REVOKED_MESSAGE, ownerSignIn, ensureFreshSession } =
  await import("../online");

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
    // The reset posts to password_reset_requests; the app may first read the
    // website's /api/config, so the request is found by its address, not by rank.
    const call = calls.find((c) => c.url.endsWith("/rest/v1/password_reset_requests"));
    expect(call).toBeDefined();
    expect(call?.body).toEqual({
      request_email: "dr.karim@rx.local",
      message: "Karim's phone",
      device_code: null,
    });
    const headers = call?.init?.headers as Record<string, string>;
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
  expect(LICENSE_REVOKED_MESSAGE).toMatch(/license was revoked/);
  expect(LICENSE_REVOKED_MESSAGE).toMatch(/Sign in with the owner account/);
  expect(LICENSE_REVOKED_MESSAGE).toMatch(/paste a new key/);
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

const admin = await import("../admin-api");

describe("clinic admin in the app", () => {
  test("a doctor login is told apart from an admin before any admin call", async () => {
    respond = () => Response.json(false);
    expect(await admin.isClinicAdmin()).toBe(false);
    expect(calls[0].url).toEndWith("/rest/v1/rpc/has_role");
    expect(calls[0].body).toEqual({ _user_id: "user-1", _role: "admin" });

    respond = () => Response.json(true);
    expect(await admin.isClinicAdmin()).toBe(true);
  });

  test("revoking takes the key away only if it is still active", async () => {
    respond = () => Response.json([{ id: "lic-1", revoked_at: "2026-11-28T10:00:00Z" }]);
    await admin.revokeKey(
      {
        id: "lic-1",
        device_code: "RXBN-1A2B-3C4D",
        plan: "clinic",
        expires_on: null,
        note: null,
        license_key: null,
        issued_at: "2026-11-01T00:00:00Z",
        revoked_at: null,
        revoke_reason: null,
        owner_email: null,
      },
      "subscription ended",
    );
    expect(calls[0].url).toEndWith("/rest/v1/licenses?id=eq.lic-1&revoked_at=is.null");
    expect(calls[0].init?.method).toBe("PATCH");
    expect(calls[0].body).toMatchObject({
      revoked_by: "user-1",
      revoke_reason: "subscription ended",
    });
  });

  test("a revoke that changed nothing is reported, not shown as success", async () => {
    respond = () => Response.json([]);
    await expect(
      admin.revokeKey(
        {
          id: "lic-1",
          device_code: "RXBN-1A2B-3C4D",
          plan: "clinic",
          expires_on: null,
          note: null,
          license_key: null,
          issued_at: "2026-11-01T00:00:00Z",
          revoked_at: null,
          revoke_reason: null,
          owner_email: null,
        },
        "",
      ),
    ).rejects.toThrow(/already changed/);
  });

  test("issuing a key goes through the website that holds the signing seed", async () => {
    respond = () =>
      Response.json({
        key: "RXBN-AAAA-BBBB-CCCC-DDDD",
        device: "RXBN-1A2B-3C4D",
        plan: "clinic",
      });
    const result = await admin.issueKey("rxbn 1a2b 3c4d", "clinic", "second chair");
    expect(result.key).toBe("RXBN-AAAA-BBBB-CCCC-DDDD");
    const post = calls.find((c) => c.url.endsWith("/api/license"));
    expect(post).toBeDefined();
    expect(post?.body).toMatchObject({ device: "RXBN-1A2B-3C4D", plan: "clinic" });
    const headers = post?.init?.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer access-token");
  });

  test("a malformed device code is rejected before the request leaves the phone", async () => {
    await expect(admin.issueKey("nonsense", "clinic", "")).rejects.toThrow(/RXBN-1A2B-3C4D/);
    expect(calls).toHaveLength(0);
  });

  test("answering a password request needs a fresh owner session", async () => {
    await setKv("owner-session", null);
    await expect(
      admin.resolveRequest(
        {
          id: "req-1",
          request_email: "abid@rx.local",
          device_code: null,
          message: null,
          status: "pending",
          created_at: "2026-11-28T09:00:00Z",
        },
        "done",
      ),
    ).rejects.toThrow(/clinic owner/);
    expect(calls).toHaveLength(0);
  });
});

describe("owner sign-in", () => {
  const authOk = () =>
    Response.json({
      access_token: "new-access",
      refresh_token: "new-refresh",
      expires_in: 3600,
      user: { id: "user-1", email: "abid@rx.local" },
    });
  const configOk = (key = "sb_publishable_live") =>
    Response.json({ url: "https://example.supabase.co", key });

  test("a settings fetch that failed is retried on the next attempt, not latched", async () => {
    // The old code marked the settings "checked" before trying, so one failed
    // fetch at cold start (phone still waking its network) left the app saying
    // "Online sign-in is not configured in this build" until it was restarted.
    let configHits = 0;
    respond = (call) => {
      if (call.url.endsWith("/api/config")) {
        configHits += 1;
        throw new TypeError("Failed to fetch");
      }
      return authOk();
    };
    await ownerSignIn("abid", "secret");
    await ownerSignIn("abid", "secret");
    expect(configHits).toBe(2);
  });

  test("a rotated publishable key is fetched again instead of failing the login", async () => {
    let configHits = 0;
    respond = (call) => {
      if (call.url.endsWith("/api/config")) {
        configHits += 1;
        // Unreachable at first, so the cached (now dead) key is the one used.
        if (configHits === 1) throw new TypeError("Failed to fetch");
        return configOk();
      }
      const headers = call.init?.headers as Record<string, string>;
      if (headers.apikey === "sb_publishable_dead") {
        return Response.json({ msg: "Invalid API key" }, { status: 401 });
      }
      return authOk();
    };
    await setKv("online-config", {
      url: "https://example.supabase.co",
      key: "sb_publishable_dead",
    });
    const signedIn = await ownerSignIn("abid", "secret");
    expect(signedIn.access_token).toBe("new-access");
    expect(configHits).toBe(2);
    const authCalls = calls.filter((c) => c.url.includes("/auth/v1/token"));
    expect(authCalls).toHaveLength(2);
    const retryHeaders = authCalls[1].init?.headers as Record<string, string>;
    expect(retryHeaders.apikey).toBe("sb_publishable_live");
  });

  test("an expired session refreshes with the refresh_token grant", async () => {
    await setKv("owner-session", { ...session, expires_at: 1 });
    respond = (call) => {
      if (call.url.includes("/auth/v1/token")) {
        expect(call.url).toContain("grant_type=refresh_token");
        return Response.json({ access_token: "fresh", refresh_token: "fresh-r", expires_in: 3600 });
      }
      return configOk();
    };
    const next = await ensureFreshSession();
    expect(next?.access_token).toBe("fresh");
  });
});
