import { createFileRoute, useNavigate, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Stethoscope } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { submitResetRequest } from "@/lib/reset-request.functions";

export const Route = createFileRoute("/auth")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (data.user) throw redirect({ to: "/" });
  },
  component: AuthPage,
});

function toEmail(username: string) {
  const u = username.trim().toLowerCase();
  if (!u) return "";
  return u.includes("@") ? u : `${u}@rx.local`;
}

function AuthPage() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [showReset, setShowReset] = useState(false);
  const [resetMsg, setResetMsg] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  const resetFn = useServerFn(submitResetRequest);

  const submitReset = async () => {
    if (!username.trim()) {
      toast.error("Type your username first");
      return;
    }
    setResetBusy(true);
    try {
      await resetFn({ data: { username: toEmail(username), message: resetMsg } });
      setResetDone(true);
      toast.success("Request sent — the admin will get back to you");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send request");
    } finally {
      setResetBusy(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: toEmail(username),
        password,
      });
      if (error) throw error;
      navigate({ to: "/" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background to-accent/30 px-4">
      <div className="w-full max-w-md rounded-xl border bg-card p-8 shadow-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="mb-3 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Stethoscope className="h-6 w-6" />
          </span>
          <h1 className="text-xl font-semibold">Rx Pad</h1>
          <p className="mt-1 text-sm text-muted-foreground">Private prescription maker</p>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Username</label>
            <input
              type="text"
              required
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Password</label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <button
            disabled={busy}
            className="w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {busy ? "Please wait…" : "Sign in"}
          </button>
        </form>
        <div className="mt-4 text-center text-sm">
          {showReset ? (
            resetDone ? (
              <div className="rounded-md border bg-muted px-3 py-2 text-muted-foreground">
                Request sent. The admin will set a new password and share it with you.
              </div>
            ) : (
              <div className="space-y-2 text-left">
                <label className="block text-sm font-medium">Forgot your password?</label>
                <textarea
                  value={resetMsg}
                  onChange={(e) => setResetMsg(e.target.value)}
                  rows={2}
                  placeholder="Optional: your name, clinic or device code (RXBN-…)"
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  disabled={resetBusy}
                  onClick={submitReset}
                  className="w-full rounded-md border px-4 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50"
                >
                  {resetBusy ? "Sending…" : `Send reset request for “${username || "…"}”`}
                </button>
              </div>
            )
          ) : (
            <button
              type="button"
              onClick={() => setShowReset(true)}
              className="text-muted-foreground underline-offset-2 hover:underline"
            >
              Forgot password?
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
