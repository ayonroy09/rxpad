import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

type Sb = SupabaseClient<Database>;

export type LoginRow = {
  user_id: string;
  email: string;
  role: "admin" | "doctor";
  role_created_at: string;
  last_sign_in_at: string | null;
  created_at: string;
  active: boolean;
  is_self: boolean;
};

export type ResetRequestRow = {
  id: string;
  request_email: string;
  message: string | null;
  device_code: string | null;
  status: "pending" | "done" | "dismissed";
  created_at: string;
  handled_at: string | null;
};

async function assertAdmin(context: { supabase: Sb; userId: string }) {
  const { data, error } = await context.supabase.rpc("has_role", {
    _role: "admin",
    _user_id: context.userId,
  });
  if (error || !data) throw new Error("Admins only");
}

export const getCredentialsOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const sb = context.supabase as Sb;
    const [{ data: users, error: usersError }, { data: requests, error: requestsError }] =
      await Promise.all([
        sb.rpc("admin_user_directory"),
        sb
          .from("password_reset_requests")
          .select("id, request_email, message, device_code, status, created_at, handled_at")
          .order("created_at", { ascending: false })
          .limit(40),
      ]);
    if (usersError) throw new Error(usersError.message);
    if (requestsError) throw new Error(requestsError.message);
    const all = (requests ?? []) as ResetRequestRow[];
    return {
      users: (users ?? []) as LoginRow[],
      requests: all.filter((r) => r.status === "pending"),
      history: all.filter((r) => r.status !== "pending").slice(0, 10),
    };
  });

export const createLoginUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: { email: string; password: string; role: "admin" | "doctor" }) =>
      d as {
        email: string;
        password: string;
        role: "admin" | "doctor";
      },
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const sb = context.supabase as Sb;
    const { data: userId, error } = await sb.rpc("admin_create_user", {
      _email: data.email,
      _password: data.password,
      _role: data.role,
    });
    if (error) throw new Error(error.message);
    return { userId: userId as string };
  });

export const setPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: { email: string; password: string }) => d as { email: string; password: string },
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const sb = context.supabase as Sb;
    const { error } = await sb.rpc("admin_set_password", {
      _email: data.email,
      _new_password: data.password,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setAccountActive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { email: string; active: boolean }) => d)
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const sb = context.supabase as Sb;
    const { error } = await sb.rpc("admin_set_user_active", {
      _email: data.email,
      _active: data.active,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setAccountRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { email: string; role: "admin" | "doctor" }) => d)
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const sb = context.supabase as Sb;
    const { error } = await sb.rpc("admin_set_user_role", {
      _email: data.email,
      _role: data.role,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Ends every session for a login. Access tokens already issued die within the hour. */
export const signOutAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { email: string }) => d)
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const sb = context.supabase as Sb;
    const { error } = await sb.rpc("admin_sign_out_user", { _email: data.email });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const resolveResetRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: { id: string; action: "done" | "dismissed"; newPassword?: string; email: string }) =>
      d as { id: string; action: "done" | "dismissed"; newPassword?: string; email: string },
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const sb = context.supabase as Sb;
    if (data.action === "done" && data.newPassword) {
      const { error } = await sb.rpc("admin_set_password", {
        _email: data.email,
        _new_password: data.newPassword,
      });
      if (error) throw new Error(error.message);
    }
    const { error } = await sb
      .from("password_reset_requests")
      .update({
        status: data.action,
        handled_at: new Date().toISOString(),
        handled_by: context.userId,
      })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
