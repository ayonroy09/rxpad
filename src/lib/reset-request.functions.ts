import { createServerFn } from "@tanstack/react-start";

/**
 * Anyone (even signed-out visitors) can file a password-reset request; the
 * admin reviews them on the Credentials page. Uses the publishable key only —
 * RLS lets anyone insert a request but read none back.
 */
export const submitResetRequest = createServerFn({ method: "POST" })
  .inputValidator(
    (d: { username: string; message?: string }) =>
      d as { username: string; message?: string },
  )
  .handler(async ({ data }) => {
    const { supabase } = await import("@/integrations/supabase/client");
    const sb = supabase as unknown as { from: (t: string) => { insert: (row: unknown) => PromiseLike<{ error: { message: string } | null }> } };
    const { error } = await sb.from("password_reset_requests").insert({
      request_email: data.username.trim().toLowerCase(),
      message: data.message?.trim() || null,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
