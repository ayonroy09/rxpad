import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";

type Sb = SupabaseClient<any>;

export type LoginRow = {
  user_id: string;
  email: string;
  role: "admin" | "doctor";
  role_created_at: string;
  last_sign_in_at: string | null;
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
    const sb = context.supabase as SupabaseClient<any>;
    const [{ data: users, error: usersError }, { data: requests, error: requestsError }] =
      await Promise.all([
        sb.rpc("admin_user_directory"),
        sb
          .from("password_reset_requests")
          .select("*")
          .eq("status", "pending")
          .order("created_at", { ascending: false }),
      ]);
    if (usersError) throw new Error(usersError.message);
    if (requestsError) throw new Error(requestsError.message);
    return { users: (users ?? []) as LoginRow[], requests };
  });

export const createLoginUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: { email: string; password: string; role: "admin" | "doctor" }) => d as {
      email: string;
      password: string;
      role: "admin" | "doctor";
    },
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const sb = context.supabase as SupabaseClient<any>;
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
  .inputValidator((d: { email: string; password: string }) => d as { email: string; password: string })
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const sb = context.supabase as SupabaseClient<any>;
    const { error } = await sb.rpc("admin_set_password", {
      _email: data.email,
      _new_password: data.password,
    });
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
    const sb = context.supabase as SupabaseClient<any>;
    if (data.action === "done" && data.newPassword) {
      const { error } = await sb.rpc("admin_set_password", {
        _email: data.email,
        _new_password: data.newPassword,
      });
      if (error) throw new Error(error.message);
    }
    const { error } = await sb
      .from("password_reset_requests")
      .update({ status: data.action, handled_at: new Date().toISOString(), handled_by: context.userId })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
