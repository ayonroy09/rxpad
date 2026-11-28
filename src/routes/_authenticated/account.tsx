import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { KeyRound, LogOut, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { generatePassword, toUsername } from "@/lib/credentials";

export const Route = createFileRoute("/_authenticated/account")({
  head: () => ({
    meta: [
      { title: "My account — Rx Pad" },
      { name: "description", content: "Change your own password and sign out of every device." },
      { property: "og:title", content: "My account — Rx Pad" },
      {
        property: "og:description",
        content: "Change your own password and sign out of every device.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AccountPage,
});

function AccountPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const user = data.user;
      if (!user) return;
      setEmail(user.email ?? "");
      supabase
        .rpc("has_role", { _user_id: user.id, _role: "admin" })
        .then(({ data: admin }) => setIsAdmin(Boolean(admin)));
    });
  }, []);

  const changePassword = async () => {
    if (!email) return;
    if (next.length < 8) return toast.error("New password must be at least 8 characters");
    if (next !== repeat) return toast.error("The two new passwords do not match");
    if (current === next) return toast.error("Choose a password you have not used here");
    setBusy(true);
    try {
      // Prove the current password before changing it: a borrowed open browser
      // must not be enough to take the account over.
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password: current,
      });
      if (signInError) throw new Error("That is not your current password");
      const { error } = await supabase.auth.updateUser({ password: next });
      if (error) throw new Error(error.message);
      setCurrent("");
      setNext("");
      setRepeat("");
      toast.success("Password changed — use the new one everywhere");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not change the password");
    } finally {
      setBusy(false);
    }
  };

  const signOutEverywhere = async () => {
    if (!window.confirm("Sign out of every device, including this one?")) return;
    await supabase.auth.signOut({ scope: "global" });
    navigate({ to: "/auth", replace: true });
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-6">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-semibold">
          <ShieldCheck className="h-5 w-5" /> My account
        </h1>
        <p className="text-sm text-muted-foreground">
          This is the same login the app uses. Changing the password here changes it everywhere:
          website, app sign-in and “Pull my data”.
        </p>
      </div>

      <div className="rounded-lg border bg-card p-4 text-sm">
        <div className="font-mono text-base">{email ? toUsername(email) : "…"}</div>
        <div className="text-muted-foreground">
          {isAdmin ? "Admin — full access to Licenses and Logins" : "Doctor — standard access"}
        </div>
      </div>

      <div className="space-y-3 rounded-lg border bg-card p-4">
        <div className="flex items-center gap-2 text-sm font-medium">
          <KeyRound className="h-4 w-4" /> Change my password
        </div>
        <label className="block text-sm">
          Current password
          <input
            type="password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            autoComplete="current-password"
            className="mt-1 w-full rounded-md border bg-background px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          New password
          <div className="mt-1 flex gap-2">
            <input
              type="password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
              autoComplete="new-password"
              className="w-full rounded-md border bg-background px-3 py-2 font-mono"
            />
            <button
              type="button"
              onClick={() => {
                const pw = generatePassword();
                setNext(pw);
                setRepeat(pw);
              }}
              className="rounded-md border px-3 text-sm"
            >
              Generate
            </button>
          </div>
        </label>
        <label className="block text-sm">
          Repeat new password
          <input
            type="password"
            value={repeat}
            onChange={(e) => setRepeat(e.target.value)}
            autoComplete="new-password"
            className="mt-1 w-full rounded-md border bg-background px-3 py-2 font-mono"
          />
        </label>
        <button
          onClick={changePassword}
          disabled={busy || !current || next.length < 8 || next !== repeat}
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
        >
          {busy ? "Saving…" : "Change password"}
        </button>
      </div>

      <div className="space-y-2 rounded-lg border bg-card p-4">
        <div className="flex items-center gap-2 text-sm font-medium">
          <LogOut className="h-4 w-4" /> Sign out everywhere
        </div>
        <p className="text-sm text-muted-foreground">
          Ends every session, including a phone that is still signed in.
        </p>
        <button onClick={signOutEverywhere} className="rounded-md border px-4 py-2 text-sm">
          Sign out of all devices
        </button>
      </div>
    </div>
  );
}
