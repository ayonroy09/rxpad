import { supabase, masterLoginConfigured, toEmail } from "./supabase";
import { formatDevice } from "./license";

/**
 * Files a password-reset request straight into the owner's database, so the
 * admin sees it on the website's Credentials page. Best effort: if the device
 * is offline or the connected mode is not configured, return a friendly error.
 */
export async function requestPasswordReset(
  username: string,
  message?: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!supabase || !masterLoginConfigured) return { ok: false, error: "offline" };
  const device = localStorage.getItem("rx2.device") ?? "";
  const { error } = await supabase.from("password_reset_requests").insert({
    request_email: toEmail(username),
    message: message?.trim() || null,
    device_code: formatDevice(device),
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
