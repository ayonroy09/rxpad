// Clinic admin inside the app — licenses, logins and password requests, with the
// same reach as the website's pages but no second window and no browser.
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  Check,
  Copy,
  Globe,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  createLogin,
  deleteKey,
  isClinicAdmin,
  issueKey,
  loadAdminSnapshot,
  resolveRequest,
  restoreKey,
  revokeKey,
  setLoginActive,
  setLoginRole,
  setPassword as setLoginPassword,
  signOutLogin,
  type AdminSnapshot,
  type IssueResult,
  type LicenseRow,
  type ResetRequest,
  type UserRow,
} from "./admin-api";
import { ensureFreshSession, ownerSignIn } from "./online";

const btn =
  "inline-flex items-center justify-center gap-2 rounded-md border bg-card px-3 py-2 text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";
const primary =
  "inline-flex items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";
const ghost =
  "inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";
const danger =
  "inline-flex items-center justify-center gap-2 rounded-md bg-destructive px-3 py-2 text-sm font-medium text-destructive-foreground hover:bg-destructive/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";
const input =
  "w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring";

type Tab = "licenses" | "logins" | "requests";
type Phase = "checking" | "signed-out" | "denied" | "ready";
type Run = (key: string, work: () => Promise<unknown>, done: string) => Promise<void>;

function short(value: string, keep = 22) {
  return value.length > keep ? `${value.slice(0, keep)}…` : value;
}

function when(iso: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
}

function statusOf(row: LicenseRow) {
  if (row.revoked_at) return { label: "Revoked", tone: "text-[#b42318]" };
  if (row.expires_on && new Date(row.expires_on) < new Date())
    return { label: "Expired", tone: "text-[#b42318]" };
  return { label: "Active", tone: "text-primary" };
}

export function AdminPage({
  onBack,
  onOpenSite,
}: {
  onBack: () => void;
  onOpenSite?: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("checking");
  const [email, setEmail] = useState("");
  const [tab, setTab] = useState<Tab>("licenses");
  const [data, setData] = useState<AdminSnapshot | null>(null);
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string>();

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      setData(await loadAdminSnapshot());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the clinic");
    } finally {
      setLoading(false);
    }
  }, []);

  const boot = useCallback(async () => {
    setPhase("checking");
    const session = await ensureFreshSession().catch(() => null);
    if (!session) {
      setPhase("signed-out");
      return;
    }
    setEmail(session.email);
    if (!(await isClinicAdmin(session))) {
      setPhase("denied");
      return;
    }
    setPhase("ready");
    await refresh();
  }, [refresh]);

  useEffect(() => {
    void boot();
  }, [boot]);

  const run: Run = async (key, work, done) => {
    setBusy(key);
    try {
      await work();
      toast.success(done);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "That did not work");
    } finally {
      setBusy(undefined);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-3 py-4">
      <header className="mb-4 flex flex-wrap items-center gap-2">
        <button type="button" className={ghost} onClick={onBack} aria-label="Back to prescriptions">
          <ArrowLeft className="size-4" /> Back
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold tracking-tight">Clinic admin</h1>
          <p className="truncate text-xs text-muted-foreground">
            {email ? `Signed in as ${email}` : "Owner sign-in required"}
          </p>
        </div>
        <button
          type="button"
          className={btn}
          onClick={() => void refresh()}
          disabled={phase !== "ready" || loading}
          aria-label="Refresh"
        >
          <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
        {onOpenSite ? (
          <button type="button" className={ghost} onClick={onOpenSite}>
            <Globe className="size-4" /> Website
          </button>
        ) : null}
      </header>

      {phase === "checking" ? (
        <div className="mx-auto max-w-md space-y-3 py-10" aria-busy="true">
          <div className="h-4 w-40 animate-pulse rounded bg-muted" />
          <div className="h-9 w-full animate-pulse rounded bg-muted" />
          <div className="h-9 w-2/3 animate-pulse rounded bg-muted" />
        </div>
      ) : phase === "signed-out" ? (
        <SignInCard onSignedIn={() => void boot()} />
      ) : phase === "denied" ? (
        <div className="rounded-lg border bg-card p-5 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <ShieldOff className="size-4 text-muted-foreground" /> This login is not an admin
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {email} can write prescriptions, but keys and logins need the admin role.
          </p>
          <div className="mt-4 flex gap-2">
            <button type="button" className={primary} onClick={() => setPhase("signed-out")}>
              Use another login
            </button>
            <button type="button" className={btn} onClick={onBack}>
              Back
            </button>
          </div>
        </div>
      ) : (
        <>
          <Stats data={data} />
          <nav className="mb-4 flex gap-1 overflow-x-auto border-b" aria-label="Admin sections">
            {(
              [
                ["licenses", "Licenses", KeyRound],
                ["logins", "Logins", Users],
                ["requests", "Password requests", ShieldCheck],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                aria-current={tab === id ? "page" : undefined}
                aria-label={label}
                className={`-mb-px inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  tab === id
                    ? "border-primary font-medium text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="size-4" /> {label}
                {id === "requests" && data?.requests.length ? (
                  <span className="rounded-full bg-primary px-1.5 py-0.5 text-[11px] font-semibold text-primary-foreground">
                    {data.requests.length}
                  </span>
                ) : null}
              </button>
            ))}
          </nav>

          {error ? (
            <div
              role="alert"
              className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm"
            >
              <span className="min-w-0 flex-1">{error}</span>
              <button type="button" className={btn} onClick={() => void refresh()}>
                Try again
              </button>
            </div>
          ) : null}

          {loading && !data ? (
            <div className="space-y-2" aria-busy="true">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-14 animate-pulse rounded-lg border bg-muted/40" />
              ))}
            </div>
          ) : tab === "licenses" ? (
            <Licenses data={data} run={run} busy={busy} />
          ) : tab === "logins" ? (
            <Logins data={data} run={run} busy={busy} />
          ) : (
            <Requests data={data} run={run} busy={busy} />
          )}
        </>
      )}
    </div>
  );
}

function SignInCard({ onSignedIn }: { onSignedIn: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  return (
    <form
      className="mx-auto max-w-md rounded-lg border bg-card p-5 shadow-sm"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(undefined);
        try {
          await ownerSignIn(username, password);
          onSignedIn();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Sign in failed");
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2 className="text-base font-semibold tracking-tight">Owner sign-in</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Sign in with the clinic account to issue keys, manage logins and answer password requests.
      </p>
      <label className="mt-4 block text-xs font-medium text-muted-foreground" htmlFor="admin-user">
        Username
      </label>
      <input
        id="admin-user"
        className={`${input} mt-1`}
        autoCapitalize="none"
        autoCorrect="off"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        required
      />
      <label className="mt-3 block text-xs font-medium text-muted-foreground" htmlFor="admin-pass">
        Password
      </label>
      <input
        id="admin-pass"
        type="password"
        className={`${input} mt-1`}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
      />
      {error ? (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <button type="submit" className={`${primary} mt-4 w-full`} disabled={busy}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : null} Sign in
      </button>
    </form>
  );
}

function Stats({ data }: { data: AdminSnapshot | null }) {
  const active = data?.licenses.filter((l) => !l.revoked_at).length ?? 0;
  const revoked = data?.licenses.filter((l) => l.revoked_at).length ?? 0;
  return (
    <dl className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
      {[
        ["Active keys", active],
        ["Revoked", revoked],
        ["Logins", data?.users.length ?? 0],
        ["Pending requests", data?.requests.length ?? 0],
      ].map(([label, value]) => (
        <div key={String(label)} className="rounded-lg border bg-card px-3 py-2 shadow-sm">
          <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</dt>
          <dd className="text-xl font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={ghost}
      aria-label={label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          toast.error("Could not copy — select the text instead");
        }
      }}
    >
      {done ? <Check className="size-4 text-primary" /> : <Copy className="size-4" />}
    </button>
  );
}

function Licenses({
  data,
  run,
  busy,
}: {
  data: AdminSnapshot | null;
  run: Run;
  busy?: string;
}) {
  const [device, setDevice] = useState("");
  const [plan, setPlan] = useState("clinic");
  const [note, setNote] = useState("");
  const [issued, setIssued] = useState<IssueResult | null>(null);
  const [reasonFor, setReasonFor] = useState<string | null>(null);
  const [deleteFor, setDeleteFor] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const rows = data?.licenses ?? [];

  return (
    <div className="space-y-4">
      <section className="rounded-lg border bg-card p-4 shadow-sm">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Plus className="size-4" /> Issue a license key
        </h2>
        <form
          className="mt-3 grid gap-2 sm:grid-cols-[1fr_9rem_auto]"
          onSubmit={async (e) => {
            e.preventDefault();
            setIssued(null);
            await run("issue", async () => setIssued(await issueKey(device, plan, note)), "Key issued");
            setDevice("");
            setNote("");
          }}
        >
          <label className="sr-only" htmlFor="issue-device">
            Device code
          </label>
          <input
            id="issue-device"
            className={input}
            placeholder="Device code, e.g. RXBN-1A2B-3C4D (or * for master)"
            value={device}
            onChange={(e) => setDevice(e.target.value)}
            required
          />
          <select
            className={input}
            aria-label="Plan"
            value={plan}
            onChange={(e) => setPlan(e.target.value)}
          >
            <option value="clinic">Clinic</option>
            <option value="admin">Admin</option>
          </select>
          <button type="submit" className={primary} disabled={busy === "issue"}>
            {busy === "issue" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <KeyRound className="size-4" />
            )}
            Issue
          </button>
          <label className="sr-only" htmlFor="issue-note">
            Note
          </label>
          <input
            id="issue-note"
            className={`${input} sm:col-span-3`}
            placeholder="Note for your records (optional)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </form>
        {issued ? (
          <div className="mt-3 rounded-md border border-primary/30 bg-primary/5 p-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {issued.reused ? "Existing key" : "New key"} for {issued.device}
            </p>
            <div className="mt-1 flex items-center gap-2">
              <code className="min-w-0 flex-1 break-all font-mono text-sm">{issued.key}</code>
              <CopyButton value={issued.key} label="Copy license key" />
            </div>
          </div>
        ) : null}
      </section>

      <section className="rounded-lg border bg-card shadow-sm">
        <div className="border-b px-4 py-3">
          <h2 className="text-sm font-semibold">Keys ({rows.length})</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Revoke switches a key off and Restore brings it back. Delete removes it for good. A{" "}
            <span className="font-mono">*</span> master key licenses every device.
          </p>
        </div>
        {rows.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">
            No keys yet. A phone that signs in from the app also gets its key listed here.
          </p>
        ) : (
          <ul className="divide-y">
            {rows.map((row) => {
              const status = statusOf(row);
              return (
                <li key={row.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-mono text-sm">{row.device_code}</span>
                    <span className="rounded-full border px-2 py-0.5 text-[11px] uppercase tracking-wide text-muted-foreground">
                      {row.plan}
                    </span>
                    <span className={`text-xs font-medium ${status.tone}`}>{status.label}</span>
                    <span className="ms-auto text-xs text-muted-foreground">
                      Issued {when(row.issued_at)}
                      {row.expires_on ? ` · expires ${when(row.expires_on)}` : ""}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {row.owner_email ?? "No owner recorded"}
                    {row.note ? ` · ${row.note}` : ""}
                    {row.revoke_reason ? ` · ${row.revoke_reason}` : ""}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1">
                    {row.license_key ? (
                      <>
                        <code className="min-w-0 truncate text-xs text-muted-foreground">
                          {short(row.license_key)}
                        </code>
                        <CopyButton
                          value={row.license_key}
                          label={`Copy key for ${row.device_code}`}
                        />
                      </>
                    ) : null}
                    {row.revoked_at ? (
                      <button
                        type="button"
                        className={btn}
                        disabled={busy === row.id}
                        onClick={() =>
                          void run(row.id, () => restoreKey(row), `${row.device_code} restored`)
                        }
                      >
                        <RotateCcw className="size-4" /> Restore
                      </button>
                    ) : reasonFor === row.id ? (
                      <form
                        className="flex flex-1 flex-wrap items-center gap-2"
                        onSubmit={async (e) => {
                          e.preventDefault();
                          await run(
                            row.id,
                            () => revokeKey(row, reason),
                            `${row.device_code} revoked`,
                          );
                          setReasonFor(null);
                          setReason("");
                        }}
                      >
                        <input
                          className={`${input} min-w-40 flex-1`}
                          placeholder="Why? The phone shows this."
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                          autoFocus
                        />
                        <button type="submit" className={primary} disabled={busy === row.id}>
                          Revoke
                        </button>
                        <button type="button" className={ghost} onClick={() => setReasonFor(null)}>
                          <X className="size-4" />
                        </button>
                      </form>
                    ) : (
                      <button type="button" className={btn} onClick={() => setReasonFor(row.id)}>
                        <ShieldOff className="size-4" /> Revoke
                      </button>
                    )}
                    {deleteFor === row.id ? (
                      <span className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          className={danger}
                          disabled={busy === row.id}
                          onClick={async () => {
                            await run(row.id, () => deleteKey(row), `${row.device_code} deleted`);
                            setDeleteFor(null);
                          }}
                        >
                          Delete for good
                        </button>
                        <button type="button" className={ghost} onClick={() => setDeleteFor(null)}>
                          <X className="size-4" />
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        className={ghost}
                        aria-label={`Delete ${row.device_code} permanently`}
                        onClick={() => {
                          setReasonFor(null);
                          setDeleteFor(row.id);
                        }}
                      >
                        <Trash2 className="size-4" /> Delete
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function Logins({ data, run, busy }: { data: AdminSnapshot | null; run: Run; busy?: string }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"doctor" | "admin">("doctor");
  const [pwFor, setPwFor] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const rows: UserRow[] = data?.users ?? [];

  return (
    <div className="space-y-4">
      <section className="rounded-lg border bg-card p-4 shadow-sm">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <UserRound className="size-4" /> Add a login
        </h2>
        <form
          className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_8rem_auto]"
          onSubmit={async (e) => {
            e.preventDefault();
            await run(
              "create",
              async () => {
                await createLogin(username, password, role);
                setUsername("");
                setPassword("");
              },
              "Login created",
            );
          }}
        >
          <label className="sr-only" htmlFor="new-user">
            Username
          </label>
          <input
            id="new-user"
            className={input}
            placeholder="Username"
            autoCapitalize="none"
            autoCorrect="off"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
          <label className="sr-only" htmlFor="new-pass">
            Password
          </label>
          <input
            id="new-pass"
            className={input}
            placeholder="Password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <select
            className={input}
            aria-label="Role"
            value={role}
            onChange={(e) => setRole(e.target.value as "doctor" | "admin")}
          >
            <option value="doctor">Doctor</option>
            <option value="admin">Admin</option>
          </select>
          <button type="submit" className={primary} disabled={busy === "create"}>
            <Plus className="size-4" /> Add
          </button>
        </form>
      </section>

      <section className="rounded-lg border bg-card shadow-sm">
        <h2 className="border-b px-4 py-3 text-sm font-semibold">Logins ({rows.length})</h2>
        {rows.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">No logins yet.</p>
        ) : (
          <ul className="divide-y">
            {rows.map((row) => (
              <li key={row.user_id} className="px-4 py-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="min-w-0 truncate text-sm font-medium">{row.email}</span>
                  <span className="rounded-full border px-2 py-0.5 text-[11px] uppercase tracking-wide text-muted-foreground">
                    {row.role}
                  </span>
                  <span
                    className={`text-xs font-medium ${row.active ? "text-primary" : "text-[#b42318]"}`}
                  >
                    {row.active ? "Active" : "Disabled"}
                  </span>
                  {row.is_self ? <span className="text-xs text-muted-foreground">you</span> : null}
                  <span className="ms-auto text-xs text-muted-foreground">
                    Last sign-in {when(row.last_sign_in_at)}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1">
                  {pwFor === row.user_id ? (
                    <form
                      className="flex flex-1 flex-wrap items-center gap-2"
                      onSubmit={async (e) => {
                        e.preventDefault();
                        await run(
                          row.user_id,
                          () => setLoginPassword(row.email, newPassword),
                          "Password changed",
                        );
                        setPwFor(null);
                        setNewPassword("");
                      }}
                    >
                      <input
                        className={`${input} min-w-40 flex-1`}
                        type="password"
                        placeholder="New password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        required
                        autoFocus
                      />
                      <button type="submit" className={primary} disabled={busy === row.user_id}>
                        Save
                      </button>
                      <button type="button" className={ghost} onClick={() => setPwFor(null)}>
                        <X className="size-4" />
                      </button>
                    </form>
                  ) : (
                    <button type="button" className={btn} onClick={() => setPwFor(row.user_id)}>
                      <KeyRound className="size-4" /> Password
                    </button>
                  )}
                  <button
                    type="button"
                    className={btn}
                    disabled={busy === row.user_id || row.is_self}
                    onClick={() =>
                      void run(
                        row.user_id,
                        () => setLoginActive(row.email, !row.active),
                        row.active ? "Login disabled" : "Login enabled",
                      )
                    }
                  >
                    {row.active ? "Disable" : "Enable"}
                  </button>
                  <button
                    type="button"
                    className={btn}
                    disabled={busy === row.user_id || row.is_self}
                    onClick={() =>
                      void run(
                        row.user_id,
                        () => setLoginRole(row.email, row.role === "admin" ? "doctor" : "admin"),
                        "Role changed",
                      )
                    }
                  >
                    {row.role === "admin" ? "Make doctor" : "Make admin"}
                  </button>
                  <button
                    type="button"
                    className={ghost}
                    disabled={busy === row.user_id}
                    onClick={() =>
                      void run(row.user_id, () => signOutLogin(row.email), "Signed out everywhere")
                    }
                  >
                    Sign out
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Requests({ data, run, busy }: { data: AdminSnapshot | null; run: Run; busy?: string }) {
  const [pwFor, setPwFor] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const rows: ResetRequest[] = data?.requests ?? [];

  return (
    <section className="rounded-lg border bg-card shadow-sm">
      <h2 className="border-b px-4 py-3 text-sm font-semibold">Password requests ({rows.length})</h2>
      {rows.length === 0 ? (
        <p className="px-4 py-6 text-sm text-muted-foreground">
          Nothing waiting. Requests filed from a locked phone appear here.
        </p>
      ) : (
        <ul className="divide-y">
          {rows.map((row) => (
            <li key={row.id} className="px-4 py-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="min-w-0 truncate text-sm font-medium">{row.request_email}</span>
                <span className="ms-auto text-xs text-muted-foreground">
                  {when(row.created_at)}
                </span>
              </div>
              {row.message ? (
                <p className="mt-1 text-sm text-muted-foreground">{row.message}</p>
              ) : null}
              <div className="mt-2 flex flex-wrap items-center gap-1">
                {pwFor === row.id ? (
                  <form
                    className="flex flex-1 flex-wrap items-center gap-2"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await run(
                        row.id,
                        async () => {
                          await setLoginPassword(row.request_email, newPassword);
                          await resolveRequest(row, "done");
                        },
                        "Password set and request closed",
                      );
                      setPwFor(null);
                      setNewPassword("");
                    }}
                  >
                    <input
                      className={`${input} min-w-40 flex-1`}
                      type="password"
                      placeholder="New password for this login"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                      autoFocus
                    />
                    <button type="submit" className={primary} disabled={busy === row.id}>
                      Set and close
                    </button>
                    <button type="button" className={ghost} onClick={() => setPwFor(null)}>
                      <X className="size-4" />
                    </button>
                  </form>
                ) : (
                  <button type="button" className={btn} onClick={() => setPwFor(row.id)}>
                    <KeyRound className="size-4" /> Set password
                  </button>
                )}
                <button
                  type="button"
                  className={ghost}
                  disabled={busy === row.id}
                  onClick={() =>
                    void run(row.id, () => resolveRequest(row, "dismissed"), "Request dismissed")
                  }
                >
                  Dismiss
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
