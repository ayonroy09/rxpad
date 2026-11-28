import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { UserPlus, Copy, RefreshCw, Inbox, ShieldOff, LogOut } from "lucide-react";
import {
  getCredentialsOverview,
  createLoginUser,
  setPassword as setPasswordFn,
  resolveResetRequest,
  setAccountActive,
  setAccountRole,
  signOutAccount,
  type LoginRow,
} from "@/lib/credentials.functions";
import { generatePassword, generateUsername, toEmail, toUsername } from "@/lib/credentials";

export const Route = createFileRoute("/_authenticated/credentials")({
  head: () => ({
    meta: [
      { title: "Login credentials — Rx Pad" },
      {
        name: "description",
        content: "Create logins, reset passwords, disable accounts and handle reset requests.",
      },
      { property: "og:title", content: "Login credentials — Rx Pad" },
      {
        property: "og:description",
        content: "Create logins, reset passwords, disable accounts and handle reset requests.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CredentialsPage,
});

const chip = (ok: boolean) =>
  ok
    ? "rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary"
    : "rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive";

function CredentialsPage() {
  const resolveFn = useServerFn(resolveResetRequest);
  const overview = useServerFn(getCredentialsOverview);
  const createUser = useServerFn(createLoginUser);
  const updateUserPassword = useServerFn(setPasswordFn);
  const activeFn = useServerFn(setAccountActive);
  const roleFn = useServerFn(setAccountRole);
  const signOutFn = useServerFn(signOutAccount);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["credentials"], queryFn: () => overview(), retry: false });

  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [usernameTouched, setUsernameTouched] = useState(false);
  const [password, setPassword] = useState("");
  const [pwTouched, setPwTouched] = useState(false);
  const [role, setRole] = useState<"admin" | "doctor">("doctor");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const [resetUser, setResetUser] = useState("");
  const [resetPw, setResetPw] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [rowBusy, setRowBusy] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<{ email: string; password: string } | null>(null);

  const effectiveUsername = usernameTouched
    ? username
    : fullName.trim()
      ? generateUsernameStable(fullName)
      : "";

  const suggest = () => {
    setUsername(generateUsername(fullName));
    setUsernameTouched(true);
  };
  const suggestPw = () => {
    setPassword(generatePassword());
    setPwTouched(true);
  };

  const refresh = () => qc.invalidateQueries({ queryKey: ["credentials"] });

  const create = async () => {
    setBusy(true);
    setCopied(false);
    try {
      await createUser({ data: { email: toEmail(effectiveUsername), password, role } });
      refresh();
      setCopied(true);
      toast.success("Login created — copy the credentials now");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not create login");
    } finally {
      setBusy(false);
    }
  };

  const doReset = async (id: string, email: string, action: "done" | "dismissed", pw?: string) => {
    setResetBusy(true);
    try {
      await resolveFn({ data: { id, action, email, newPassword: pw } });
      refresh();
      toast.success(
        action === "done" ? "Password set — send it to the doctor" : "Request dismissed",
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not handle request");
    } finally {
      setResetBusy(false);
    }
  };

  const setOwnPassword = async () => {
    setResetBusy(true);
    try {
      await updateUserPassword({ data: { email: resetUser.trim(), password: resetPw } });
      toast.success("Password updated");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not set password");
    } finally {
      setResetBusy(false);
    }
  };

  const resetRow = async (u: LoginRow) => {
    const pw = generatePassword();
    setRowBusy(u.email);
    try {
      await updateUserPassword({ data: { email: u.email, password: pw } });
      setRevealed({ email: u.email, password: pw });
      toast.success("New password set — copy it now");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not reset");
    } finally {
      setRowBusy(null);
    }
  };

  const toggleActive = async (u: LoginRow) => {
    const next = !u.active;
    if (!next && !window.confirm(`Disable ${toUsername(u.email)}? They are signed out everywhere.`))
      return;
    setRowBusy(u.email);
    try {
      await activeFn({ data: { email: u.email, active: next } });
      refresh();
      toast.success(next ? "Login enabled" : "Login disabled and signed out everywhere");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not change the login");
    } finally {
      setRowBusy(null);
    }
  };

  const changeRole = async (u: LoginRow, next: "admin" | "doctor") => {
    if (
      !window.confirm(
        next === "admin"
          ? `Give ${toUsername(u.email)} full admin access?`
          : `Remove admin access from ${toUsername(u.email)}?`,
      )
    )
      return;
    setRowBusy(u.email);
    try {
      await roleFn({ data: { email: u.email, role: next } });
      refresh();
      toast.success("Role updated");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not change the role");
    } finally {
      setRowBusy(null);
    }
  };

  const signOutRow = async (u: LoginRow) => {
    if (!window.confirm(`Sign ${toUsername(u.email)} out of every device?`)) return;
    setRowBusy(u.email);
    try {
      await signOutFn({ data: { email: u.email } });
      toast.success("Signed out everywhere (open pages die within the hour)");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not sign out");
    } finally {
      setRowBusy(null);
    }
  };

  const copy = (t: string) => navigator.clipboard.writeText(t).then(() => toast.success("Copied"));

  if (q.isError)
    return <div className="mx-auto max-w-3xl p-6 text-muted-foreground">Admins only.</div>;

  const users = q.data?.users ?? [];
  const pending = q.data?.requests ?? [];
  const history = q.data?.history ?? [];

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-semibold">
          <UserPlus className="h-5 w-5" /> Login credentials
        </h1>
        <p className="text-sm text-muted-foreground">
          Create usernames and passwords for website logins, and answer reset requests. One login is
          all a doctor needs: sign in once in the app and that phone is licensed automatically —
          nothing to hand over. Use the Licenses page only for a phone that was never online.
        </p>
      </div>

      <div className="rounded-lg border bg-card">
        <div className="flex items-center gap-2 border-b px-4 py-2 text-sm font-medium">
          <Inbox className="h-4 w-4" /> Reset requests
          {pending.length ? (
            <span className="rounded-full bg-destructive px-2 py-0.5 text-xs text-white">
              {pending.length}
            </span>
          ) : null}
        </div>
        <div className="divide-y text-sm">
          {pending.map((r) => (
            <div key={r.id} className="space-y-2 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono">{toUsername(r.request_email)}</span>
                {r.device_code ? (
                  <span className="text-xs text-muted-foreground">device {r.device_code}</span>
                ) : null}
                <span className="text-xs text-muted-foreground">
                  {new Date(r.created_at).toLocaleString()}
                </span>
              </div>
              {r.message ? <div className="text-muted-foreground">“{r.message}”</div> : null}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={resetPw}
                  onChange={(e) => setResetPw(e.target.value)}
                  placeholder="New password"
                  className="w-44 rounded-md border bg-background px-2 py-1 font-mono"
                />
                <button
                  onClick={() => setResetPw(generatePassword())}
                  className="inline-flex items-center gap-1 rounded-md border px-2 py-1"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Generate
                </button>
                <button
                  disabled={resetBusy || resetPw.length < 8}
                  onClick={() => doReset(r.id, r.request_email, "done", resetPw)}
                  className="rounded-md bg-primary px-3 py-1 text-primary-foreground disabled:opacity-50"
                >
                  Set password
                </button>
                <button
                  disabled={resetBusy}
                  onClick={() => doReset(r.id, r.request_email, "dismissed")}
                  className="rounded-md border px-3 py-1"
                >
                  Dismiss
                </button>
              </div>
            </div>
          ))}
          {!pending.length ? (
            <div className="px-4 py-3 text-muted-foreground">No pending reset requests.</div>
          ) : null}
        </div>
        {history.length ? (
          <div className="border-t px-4 py-3">
            <div className="mb-1 text-xs font-medium text-muted-foreground">Recently handled</div>
            <ul className="space-y-1 text-xs text-muted-foreground">
              {history.map((r) => (
                <li key={r.id}>
                  {toUsername(r.request_email)} · {r.status} ·{" "}
                  {new Date(r.handled_at ?? r.created_at).toLocaleDateString()}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      <div className="grid gap-4 rounded-lg border bg-card p-4 md:grid-cols-2">
        <label className="text-sm">
          Person's name
          <input
            value={fullName}
            onChange={(e) => {
              setFullName(e.target.value);
              if (!usernameTouched) setUsername(generateUsernameStable(e.target.value));
            }}
            placeholder="e.g. Abid Hasan"
            className="mt-1 w-full rounded-md border bg-background px-3 py-2"
          />
        </label>
        <label className="text-sm">
          Username
          <div className="mt-1 flex gap-2">
            <input
              value={effectiveUsername}
              onChange={(e) => {
                setUsername(e.target.value);
                setUsernameTouched(true);
              }}
              className="w-full rounded-md border bg-background px-3 py-2 font-mono"
            />
            <button onClick={suggest} className="rounded-md border px-2" title="Suggest">
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </label>
        <label className="text-sm">
          Password
          <div className="mt-1 flex gap-2">
            <input
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setPwTouched(true);
              }}
              className="w-full rounded-md border bg-background px-3 py-2 font-mono"
            />
            <button onClick={suggestPw} className="rounded-md border px-2" title="Generate">
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
          {!pwTouched ? (
            <span className="text-xs text-muted-foreground">Click the arrow for a strong one.</span>
          ) : null}
        </label>
        <label className="text-sm">
          Role
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as "admin" | "doctor")}
            className="mt-1 w-full rounded-md border bg-background px-3 py-2"
          >
            <option value="doctor">Doctor (standard)</option>
            <option value="admin">Admin (full access)</option>
          </select>
        </label>
        <div className="md:col-span-2 flex flex-wrap items-center gap-3">
          <button
            disabled={busy || !effectiveUsername.trim() || password.length < 8}
            onClick={create}
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {busy ? "Creating…" : "Create login"}
          </button>
          {copied && effectiveUsername && password ? (
            <div className="rounded-md border bg-muted px-3 py-2 font-mono text-sm">
              {effectiveUsername} / {password}
              <button
                onClick={() => copy(`${effectiveUsername} / ${password}`)}
                className="ml-2 text-primary"
              >
                Copy both
              </button>
            </div>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 rounded-lg border bg-card p-4 md:grid-cols-2">
        <div className="text-sm font-medium md:col-span-2">Set a password directly</div>
        <label className="text-sm">
          Username
          <input
            value={resetUser}
            onChange={(e) => setResetUser(e.target.value)}
            placeholder="existing username"
            className="mt-1 w-full rounded-md border bg-background px-3 py-2 font-mono"
          />
        </label>
        <label className="text-sm">
          New password
          <div className="mt-1 flex gap-2">
            <input
              value={resetPw}
              onChange={(e) => setResetPw(e.target.value)}
              className="w-full rounded-md border bg-background px-3 py-2 font-mono"
            />
            <button
              onClick={() => setResetPw(generatePassword())}
              className="rounded-md border px-2"
              title="Generate"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </label>
        <div className="md:col-span-2">
          <button
            disabled={resetBusy || !resetUser.trim() || resetPw.length < 8}
            onClick={setOwnPassword}
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            Update password
          </button>
        </div>
      </div>

      <div className="rounded-lg border bg-card">
        <div className="flex items-center justify-between border-b px-4 py-2 text-sm font-medium">
          <span>Logins</span>
          <span className="text-muted-foreground">{users.length} total</span>
        </div>
        <div className="divide-y text-sm">
          {users.map((u) => (
            <div key={u.user_id} className="space-y-2 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono">{toUsername(u.email)}</span>
                {u.is_self ? (
                  <span className="rounded-full bg-accent px-2 py-0.5 text-xs">you</span>
                ) : null}
                <span className={chip(u.active)}>{u.active ? "Active" : "Disabled"}</span>
                <span className="text-xs text-muted-foreground">
                  {u.role} · last sign-in{" "}
                  {u.last_sign_in_at ? new Date(u.last_sign_in_at).toLocaleString() : "never"}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={u.role}
                  disabled={u.is_self || rowBusy === u.email}
                  onChange={(e) => changeRole(u, e.target.value as "admin" | "doctor")}
                  className="rounded-md border bg-background px-2 py-1 text-sm disabled:opacity-50"
                  title={u.is_self ? "You cannot change your own role" : "Change role"}
                >
                  <option value="doctor">Doctor</option>
                  <option value="admin">Admin</option>
                </select>
                <button
                  onClick={() => resetRow(u)}
                  disabled={rowBusy === u.email}
                  className="inline-flex items-center gap-1 rounded-md border px-2 py-1 disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Reset password
                </button>
                <button
                  onClick={() => toggleActive(u)}
                  disabled={rowBusy === u.email || u.is_self}
                  className="inline-flex items-center gap-1 rounded-md border px-2 py-1 disabled:opacity-50"
                  title={u.is_self ? "You cannot disable your own login" : undefined}
                >
                  <ShieldOff className="h-3.5 w-3.5" /> {u.active ? "Disable" : "Enable"}
                </button>
                <button
                  onClick={() => signOutRow(u)}
                  disabled={rowBusy === u.email}
                  className="inline-flex items-center gap-1 rounded-md border px-2 py-1 disabled:opacity-50"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sign out
                </button>
              </div>
              {revealed?.email === u.email ? (
                <div className="rounded-md border bg-muted px-3 py-2 font-mono text-sm">
                  {toUsername(u.email)} / {revealed.password}
                  <button
                    onClick={() => copy(`${toUsername(u.email)} / ${revealed.password}`)}
                    className="ml-2 inline-flex items-center gap-1 text-primary"
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </button>
                  <button onClick={() => setRevealed(null)} className="ml-2 text-muted-foreground">
                    Hide
                  </button>
                </div>
              ) : null}
            </div>
          ))}
          {!users.length ? (
            <div className="px-4 py-3 text-muted-foreground">No logins yet.</div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

// Derive a stable suggestion while typing without regenerating each keystroke.
function generateUsernameStable(name: string) {
  const slug =
    name
      .toLowerCase()
      .replace(/^(dr|prof)\.?\s+/i, "")
      .replace(/[^a-z0-9]+/g, ".")
      .replace(/^\.+|\.+$/g, "")
      .slice(0, 24) || "user";
  return `${slug}42`;
}
