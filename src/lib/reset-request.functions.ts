import { createServerFn } from "@tanstack/react-start";

/**
 * Anyone (even signed-out visitors) can file a password-reset request; the
 * admin reviews them on the Credentials page. Uses the publishable key only —
 * RLS lets anyone insert a request but read none back.
 */
export const submitResetRequest = createServerFn({ method: "POST" })
  .inputValidator(
    (d: { username: string; message?: string }) => d as { username: string; message?: string },
  )
  .handler(async ({ data }) => {
    const { supabaseServerEnv } = await import("@/lib/server-env");
    const { url, key, missing } = supabaseServerEnv();
    if (missing.length) throw new Error("Password reset service is not configured.");
    const response = await fetch(`${url}/rest/v1/rpc/submit_password_reset`, {
      method: "POST",
      headers: {
        apikey: key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        _username: String(data.username ?? ""),
        _device_code: null,
        _message: data.message?.trim() || null,
      }),
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { message?: string };
      throw new Error(body.message || "Could not submit reset request");
    }
    return { ok: true };
  });
