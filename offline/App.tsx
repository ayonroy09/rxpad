import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { askConfirm, registerConfirmHandler } from "./confirm";
import { toast } from "sonner";
import { format } from "date-fns";
import {
  KeyRound,
  Plus,
  Printer,
  Settings,
  Users,
  ArrowLeft,
  Trash2,
  Save,
  Globe,
  Download,
  Upload,
  Pencil,
  Search,
  FileDown,
  LogIn,
  RefreshCw,
  CheckCircle2,
  ShieldCheck,
  Check,
  Repeat,
  Eye,
  EyeOff,
} from "lucide-react";
import { AdvicePickerCore } from "@/components/AdvicePickerCore";
import { FontPicker } from "@/components/FontPicker";
import { PrescriptionPad, formatRxDate } from "@/components/PrescriptionPad";
import { RxSymbol } from "@/components/RxSymbol";
import { ScaledPadFrame } from "@/components/ScaledPadFrame";
import { WATERMARK_OPTIONS } from "@/components/RxWatermark";
import { generatePatientId } from "@/lib/patient-id";
import {
  PAD_DESIGNS,
  type DoctorProfile,
  type Medicine,
  type PadDesign,
  type PracticeMode,
  type Prescription,
} from "@/lib/rx-types";
import type { LicenseInfo } from "@/lib/license";
import { uid } from "@/lib/uid";
import {
  db,
  loadDoctor,
  setKv,
  exportBackup,
  importBackup,
  loadMedicines,
  searchMedicineList,
  searchDirectory,
  type DirectoryEntry,
  type OfflineMedicine,
} from "./db";
import { activate, checkStoredLicense, deactivate, deviceLabel, getDeviceHex } from "./licensing";
import {
  ONLINE_SIGN_IN_URL,
  ONLINE_URL,
  openSite,
  printPage,
  saveTextFile,
  setWindowTitle,
} from "./native";
import {
  getOwnerSession,
  ownerSignIn,
  ownerSignOut,
  pullOwnerData,
  onlineConfigured,
  licenseStatus,
  requestPasswordReset,
  isClinicAdmin,
  LICENSE_REVOKED_MESSAGE,
  type OwnerSession,
} from "./online";
import { describeSync, markPrescriptionDeleted, syncAll } from "./sync";
import { savePrescriptionPdf } from "@/lib/rx-pdf";
import { clinicFieldsFromDirectory } from "@/lib/clinic-apply";
import { encryptBackup, decryptBackup } from "@/lib/backup-crypto";
import { importDirectoryPack, loadBundledDirectory } from "./db";
import { LICENSE_PUBLIC_KEY } from "./license-public-key";
import { MENU_ACTIONS } from "./menu-actions";

type View =
  | { name: "list" }
  | { name: "edit"; id?: string; from?: string; copyMeds?: boolean }
  | { name: "view"; id: string }
  | { name: "settings" }
  | { name: "admin" };

const input =
  "w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring";
const btn =
  "inline-flex items-center justify-center gap-2 rounded-md border bg-card px-3 py-2 text-sm hover:bg-accent";
const primary =
  "inline-flex items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50";
const secondary =
  "inline-flex items-center justify-center gap-2 rounded-md border bg-secondary px-3 py-2 text-sm hover:bg-accent disabled:opacity-50";
const ghost =
  "inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50";

export function App() {
  const [device, setDevice] = useState("");
  const [license, setLicense] = useState<LicenseInfo | null | undefined>(undefined);
  const [licenseError, setLicenseError] = useState<string>();
  const [view, setView] = useState<View>({ name: "list" });

  const dirtyRef = useRef(false);
  const setDirty = useCallback((dirty: boolean) => {
    dirtyRef.current = dirty;
  }, []);
  // In-app confirm dialog (window.confirm never shows in the Android/Windows shells).
  const [confirmAsk, setConfirmAsk] = useState<{
    message: string;
    resolve: (v: boolean) => void;
  } | null>(null);
  useEffect(() => {
    registerConfirmHandler(
      (message) => new Promise<boolean>((resolve) => setConfirmAsk({ message, resolve })),
    );
    return () => registerConfirmHandler(null);
  }, []);
  const allowLeave = useCallback(
    (): Promise<boolean> =>
      dirtyRef.current ? askConfirm("Discard unsaved changes?") : Promise.resolve(true),
    [],
  );
  const [syncing, setSyncing] = useState(false);
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);

  const navigate = useCallback(
    async (next: View) => {
      if (!(await allowLeave())) return;
      if (next.name === "admin") {
        if (!ONLINE_URL) {
          toast.error("Website address is not configured in this build.");
          return;
        }
        openSite(`${ONLINE_URL}/licenses`);
        return;
      }
      setDirty(false);
      setView(next);
    },
    [allowLeave, setDirty],
  );

  useEffect(() => {
    const refreshSession = () => {
      void getOwnerSession().then((s) => setSignedInEmail(s?.email ?? null));
    };
    refreshSession();
    window.addEventListener("rxpad:profile-updated", refreshSession);
    return () => window.removeEventListener("rxpad:profile-updated", refreshSession);
  }, [license]);

  const runHeaderSync = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      const stats = await syncAll();
      if (!stats) {
        toast.info("Sign in via Settings to sync prescriptions across devices");
        return;
      }
      toast.success(describeSync(stats));
      if (stats.profilePulled) window.dispatchEvent(new Event("rxpad:profile-updated"));
      window.dispatchEvent(new Event("rxpad:rx-synced"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  // Android hardware Back: close any open confirm modal before navigating back.
  useEffect(() => {
    (window as unknown as { __rxBack?: () => boolean }).__rxBack = () => {
      if (confirmAsk) {
        confirmAsk.resolve(false);
        setConfirmAsk(null);
        return true;
      }
      if (view.name === "list") return false;
      void navigate({ name: "list" });
      return true;
    };
    return () => {
      delete (window as unknown as { __rxBack?: () => boolean }).__rxBack;
    };
  }, [confirmAsk, view, navigate]);

  // The Windows menu bar reaches the same actions the buttons do, so a keyboard
  // user never has to hunt for a control.
  useEffect(() => {
    const w = window as unknown as {
      __rxOnMenu?: (action: string) => void;
      __rxRxActions?: Record<string, () => void>;
    };
    w.__rxOnMenu = (action) => {
      const intent = MENU_ACTIONS[action];
      if (!intent) {
        toast.error("That menu item is not available in this window.");
        return;
      }
      if (intent.kind === "reload") {
        window.location.reload();
        return;
      }
      if (intent.kind === "nav") {
        navigate({ name: intent.view });
        return;
      }
      const prescriptionAction = w.__rxRxActions?.[intent.action];
      if (prescriptionAction) prescriptionAction();
      else toast.error("Open a prescription first.");
    };
    return () => {
      delete w.__rxOnMenu;
    };
  }, [navigate]);

  // The window carries the clinic's own name, like any installed program.
  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const profile = await loadDoctor();
        if (!alive) return;
        setWindowTitle(
          profile?.practice_mode !== "personal" && profile?.clinic_name_en
            ? `Rx Pad — ${profile.clinic_name_en}`
            : profile?.name_en
              ? `Rx Pad — ${profile.name_en}`
              : "Rx Pad",
        );
      } catch {
        setWindowTitle("Rx Pad");
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    loadBundledDirectory().catch(() => {});
  }, []);

  useEffect(() => {
    (async () => {
      const d = await getDeviceHex();
      setDevice(d);
      const r = await checkStoredLicense(d);
      setLicense(r.info);
      setLicenseError(r.error);
      // A revoked phone must lock itself as soon as it can reach the server.
      // Offline, the stored key keeps working until its expiry — that is the
      // documented limit of offline licensing.
      if (r.info && onlineConfigured()) {
        const state = await licenseStatus(d).catch(() => null);
        if (state?.status === "revoked") {
          await deactivate();
          setLicense(null);
          setLicenseError(LICENSE_REVOKED_MESSAGE);
        }
      }
    })();
  }, []);

  if (license === undefined)
    return (
      <div className="flex min-h-screen items-center justify-center text-muted-foreground">
        Loading…
      </div>
    );
  if (!license) return <Activation device={device} error={licenseError} onDone={setLicense} />;

  return (
    <div className="min-h-screen bg-background">
      <header className="no-print sticky top-0 z-20 border-b bg-card">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-3 py-2.5">
          <button
            type="button"
            onClick={() => navigate({ name: "list" })}
            className="flex min-w-0 items-center gap-2 font-semibold"
          >
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <RxSymbol size={20} />
            </span>
            <span className="truncate">Rx Pad</span>
            {license.plan === "admin" ? (
              <span className="shrink-0 rounded bg-accent px-1.5 py-0.5 text-[10px] font-medium text-accent-foreground">
                ADMIN
              </span>
            ) : null}
          </button>
          <nav className="flex shrink-0 items-center gap-1 text-sm">
            {signedInEmail ? (
              <button
                type="button"
                aria-label="Sync now"
                disabled={syncing}
                className={btn}
                onClick={runHeaderSync}
                title={`Signed in as ${signedInEmail}`}
              >
                <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
                <span className="hidden sm:inline">{syncing ? "Syncing…" : "Sync"}</span>
              </button>
            ) : null}
            {license.plan === "admin" && ONLINE_URL ? (
              <button
                type="button"
                aria-label="Admin portal"
                className={btn}
                onClick={() => void navigate({ name: "admin" })}
              >
                <ShieldCheck className="h-4 w-4" /> <span className="hidden sm:inline">Admin</span>
              </button>
            ) : null}
            <button
              type="button"
              aria-label="Patients"
              className={btn}
              onClick={() => navigate({ name: "list" })}
            >
              <Users className="h-4 w-4" />
              <span className="hidden sm:inline">Patients</span>
            </button>
            <button
              type="button"
              aria-label="New prescription"
              className={btn}
              onClick={() => navigate({ name: "edit" })}
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">New</span>
            </button>
            <button
              type="button"
              aria-label="Settings"
              className={btn}
              onClick={() => navigate({ name: "settings" })}
            >
              <Settings className="h-4 w-4" />
              <span className="hidden sm:inline">Settings</span>
            </button>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-3 py-4">
        {view.name === "list" ? (
          <PatientList
            onOpen={(id) => void navigate({ name: "view", id })}
            onNew={() => void navigate({ name: "edit" })}
          />
        ) : null}
        {view.name === "edit" ? (
          <RxEditor
            key={`${view.id ?? "new"}:${view.from ?? ""}:${view.copyMeds ? "1" : "0"}`}
            setDirty={setDirty}
            id={view.id}
            from={view.from}
            copyMeds={view.copyMeds}
            go={(next) => void navigate(next)}
            onSaved={(id) => void navigate({ name: "view", id })}
          />
        ) : null}
        {view.name === "view" ? <RxView id={view.id} go={(next) => void navigate(next)} /> : null}
        {view.name === "settings" ? (
          <SettingsPage
            setDirty={setDirty}
            license={license}
            device={device}
            setLicense={setLicense}
            go={(next) => void navigate(next)}
            onLogout={async () => {
              await deactivate();
              setLicense(null);
            }}
          />
        ) : null}
      </main>
      {confirmAsk
        ? createPortal(
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
              role="dialog"
              aria-modal="true"
              aria-label="Confirm"
            >
              <div className="w-full max-w-sm rounded-lg border bg-card p-4 shadow-lg">
                <p className="text-sm">{confirmAsk.message}</p>
                <div className="mt-4 flex justify-end gap-2">
                  <button
                    type="button"
                    className={ghost}
                    onClick={() => {
                      confirmAsk.resolve(false);
                      setConfirmAsk(null);
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className={primary}
                    onClick={() => {
                      confirmAsk.resolve(true);
                      setConfirmAsk(null);
                    }}
                  >
                    Confirm
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

function Activation({
  device,
  error,
  onDone,
}: {
  device: string;
  error?: string;
  onDone: (l: LicenseInfo) => void;
}) {
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [forgotUser, setForgotUser] = useState("");
  const [forgotNote, setForgotNote] = useState("");
  const [forgotBusy, setForgotBusy] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const sendResetRequest = async () => {
    setForgotBusy(true);
    try {
      await requestPasswordReset(forgotUser, forgotNote);
      toast.success("Request sent — the clinic owner sees it on the website");
      setForgotNote("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not send the request");
    } finally {
      setForgotBusy(false);
    }
  };
  const importKeyFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      const content = (await file.text()).trim();
      setKey(content);
      const info = await activate(device, content);
      toast.success(info.plan === "admin" ? "Unlocked with admin access" : "License activated");
      onDone(info);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid license file");
    } finally {
      setBusy(false);
    }
  };
  const submit = async () => {
    setBusy(true);
    try {
      const info = await activate(device, key);
      toast.success(info.plan === "admin" ? "Unlocked with admin access" : "License activated");
      onDone(info);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Invalid key");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background to-accent/40 px-4">
      <div className="w-full max-w-md space-y-5 rounded-xl border bg-card p-6 shadow-sm">
        <div className="text-center">
          <div className="mx-auto mb-3 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <RxSymbol size={28} />
          </div>
          <h1 className="text-xl font-semibold">Sign in to Rx Pad</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            One account for the app and the website. Sign in once: this phone is licensed and your
            clinic details arrive with it. After that it works offline.
          </p>
        </div>
        {error ? (
          <p className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">{error}</p>
        ) : null}
        {showForgot ? null : (
          <OwnerSignIn
            device={device}
            onActivated={(l) => {
              onDone(l);
            }}
          />
        )}
        <div className="border-t pt-4">
          <button
            type="button"
            aria-expanded={showForgot}
            onClick={() => setShowForgot((v) => !v)}
            className="text-sm font-medium"
          >
            Forgot your password?
          </button>
          {showForgot ? (
            <div className="mt-3 space-y-2">
              <label className="block text-sm font-medium">
                Username
                <input
                  value={forgotUser}
                  onChange={(e) => setForgotUser(e.target.value)}
                  autoCapitalize="none"
                  className={`${input} mt-1`}
                />
              </label>
              <label className="block text-sm font-medium">
                Message (optional)
                <textarea
                  value={forgotNote}
                  onChange={(e) => setForgotNote(e.target.value)}
                  rows={2}
                  placeholder="e.g. This is Dr. Karim's phone"
                  className={`${input} mt-1`}
                />
              </label>
              <button
                type="button"
                disabled={forgotBusy || !forgotUser.trim()}
                onClick={sendResetRequest}
                className={`${primary} w-full`}
              >
                {forgotBusy ? "Sending…" : "Send reset request"}
              </button>
              <p className="text-xs text-muted-foreground">
                The clinic owner (admin) sees this on the website's Logins page, sets a new password
                and sends it to you. Your clinic data stays on this phone.
              </p>
            </div>
          ) : null}
        </div>
        <details className="rounded-lg border bg-muted/40 p-3">
          <summary className="cursor-pointer text-sm font-medium">
            Set up without internet — use a license key
          </summary>
          <div className="mt-3 space-y-3">
            <div className="rounded-lg border bg-card p-3 text-center">
              <div className="text-xs text-muted-foreground">Device Code</div>
              <div className="mt-1 font-mono text-2xl font-semibold tracking-wider">
                {deviceLabel(device)}
              </div>
              <button
                type="button"
                className="mt-1 text-xs text-primary"
                onClick={() =>
                  navigator.clipboard
                    ?.writeText(deviceLabel(device))
                    .then(() => toast.success("Copied"))
                }
              >
                Copy code
              </button>
            </div>
            <label className="block text-sm font-medium">
              License key
              <textarea
                value={key}
                onChange={(e) => setKey(e.target.value)}
                rows={4}
                placeholder="Paste the full key here"
                className={`${input} mt-1 font-mono`}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy || key.trim().length < 20}
                onClick={submit}
                className={`${primary} flex-1`}
              >
                <KeyRound className="h-4 w-4" /> {busy ? "Checking…" : "Activate"}
              </button>
              <label className={`${btn} cursor-pointer`}>
                <Upload className="h-4 w-4" /> Import .rxkey
                <input
                  type="file"
                  accept=".rxkey,.txt,text/plain"
                  onChange={importKeyFile}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </details>
      </div>
    </div>
  );
}

/** In-app owner sign-in: authorizes this device to pull its key and template — no browser. */
export function OwnerSignIn({
  device,
  compact,
  onActivated,
  onRevoked,
}: {
  device: string;
  compact?: boolean;
  onActivated?: (l: LicenseInfo) => void;
  onRevoked?: () => void;
}) {
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string>();
  const [session, setSession] = useState<OwnerSession | null>(null);
  const [pulled, setPulled] = useState<string>("");
  const [adminUser, setAdminUser] = useState(false);

  useEffect(() => {
    getOwnerSession().then((s) => {
      setSession(s);
      if (s) void isClinicAdmin().then(setAdminUser);
      else setAdminUser(false);
    });
  }, []);

  const pull = async () => {
    const r = await pullOwnerData(device, activate);
    let syncText: string | null = null;
    try {
      const stats = await syncAll();
      if (stats) syncText = describeSync(stats);
    } catch (syncError) {
      syncText = `data sync failed: ${
        syncError instanceof Error ? syncError.message : "unknown error"
      }`;
    }
    const parts = [
      r.activated ? "this device is licensed" : null,
      r.profile ? "clinic & doctor details pulled" : null,
      syncText,
      r.activated
        ? null
        : "signed in, but this phone could not be licensed — check the internet and tap Pull again",
    ].filter(Boolean);
    setPulled(parts.length ? parts.join(" · ") : "Nothing new on the server");
    if (r.activated) {
      const l = await checkStoredLicense(device);
      if (l.info) onActivated?.(l.info);
    }
    if (r.profile) window.dispatchEvent(new Event("rxpad:profile-updated"));
    void isClinicAdmin().then(setAdminUser);
  };

  // The Supabase pair arrives from the site's /api/config on the first request, so
  // only a missing site address means this build cannot sign in at all.
  if (!ONLINE_URL) {
    return compact ? null : (
      <p className="text-sm text-muted-foreground">
        Online sign-in is not configured in this build. Activate with a license key instead.
      </p>
    );
  }

  if (session) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2 rounded-md bg-muted/50 p-3">
          <CheckCircle2 className="h-4 w-4 text-accent" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{session.email}</p>
            {pulled ? <p className="text-xs text-muted-foreground">{pulled}</p> : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={`${secondary} flex-1`}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await pull();
              } catch (e) {
                const message = e instanceof Error ? e.message : "Pull failed";
                if (message === LICENSE_REVOKED_MESSAGE) onRevoked?.();
                toast.error(message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} />
            {busy ? "Pulling…" : "Pull my data"}
          </button>
          <button
            type="button"
            className={ghost}
            disabled={busy}
            onClick={async () => {
              await ownerSignOut();
              setSession(null);
              setPulled("");
            }}
          >
            Sign out
          </button>
        </div>
        {ONLINE_URL ? (
          <button
            type="button"
            className={`${ghost} w-full`}
            onClick={() => openSite(adminUser ? `${ONLINE_URL}/licenses` : ONLINE_SIGN_IN_URL)}
          >
            <Globe className="h-4 w-4" />{" "}
            {adminUser ? "Open Admin & Licensing Portal (in app)" : "Open Rx Pad Website (in app)"}
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        if (!user.trim() || !pass) {
          setFormError("Type your username and password.");
          return;
        }
        setFormError(undefined);
        setBusy(true);
        try {
          const s = await ownerSignIn(user, pass);
          setSession(s);
          toast.success("Signed in");
          try {
            await pull();
          } catch (pullError) {
            toast.warning(
              pullError instanceof Error ? pullError.message : "Signed in, but the pull failed",
            );
          }
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "Sign in failed");
        } finally {
          setBusy(false);
        }
      }}
    >
      <p className="text-sm text-muted-foreground">
        Use the username and password your clinic admin gave you — the same login as the website.
        Internet is needed for this one sign-in.
      </p>
      <label className="block text-sm font-medium">
        Username
        <input
          value={user}
          onChange={(e) => setUser(e.target.value)}
          autoCapitalize="none"
          autoComplete="username"
          className={`${input} mt-1`}
          placeholder="e.g. admin"
        />
      </label>
      <label className="block text-sm font-medium">
        Password
        <input
          type="password"
          value={pass}
          onChange={(e) => setPass(e.target.value)}
          autoComplete="current-password"
          className={`${input} mt-1`}
          placeholder="Your owner password"
        />
      </label>
      <button type="submit" disabled={busy} className={`${primary} w-full`}>
        <LogIn className="h-4 w-4" /> {busy ? "Signing in…" : "Sign in"}
      </button>
      {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
    </form>
  );
}

function PatientList({ onOpen, onNew }: { onOpen: (id: string) => void; onNew: () => void }) {
  const [rows, setRows] = useState<Prescription[]>([]);
  const [q, setQ] = useState("");
  useEffect(() => {
    const load = () => db.prescriptions.orderBy("created_at").reverse().toArray().then(setRows);
    load();
    window.addEventListener("rxpad:rx-synced", load);
    return () => window.removeEventListener("rxpad:rx-synced", load);
  }, []);
  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return rows;
    return rows.filter((r) =>
      [r.patient_name, r.mobile, r.patient_id].some((v) => (v ?? "").toLowerCase().includes(t)),
    );
  }, [rows, q]);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            value={q}
            aria-label="Search patient, mobile or ID"
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search patient, mobile or ID"
            className={`${input} pl-9`}
          />
        </div>
        <button type="button" onClick={onNew} className={primary}>
          <Plus className="h-4 w-4" /> New prescription
        </button>
      </div>
      <div className="divide-y rounded-lg border bg-card">
        {filtered.map((r) => (
          <button
            type="button"
            key={r.id}
            onClick={() => onOpen(r.id)}
            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-accent"
          >
            <div className="min-w-0">
              <div className="truncate font-medium">{r.patient_name}</div>
              <div className="text-xs text-muted-foreground">
                {[r.age, r.sex, r.mobile, r.patient_id].filter(Boolean).join(" · ")}
              </div>
            </div>
            <div className="shrink-0 text-xs text-muted-foreground">
              {formatRxDate(r.visit_date)}
            </div>
          </button>
        ))}
        {!filtered.length ? (
          <div className="px-4 py-10 text-center text-sm text-muted-foreground">
            No prescriptions yet. Tap “New prescription” to start.
          </div>
        ) : null}
      </div>
    </div>
  );
}

type LocalMedicine = Medicine & { _uid: string };
type LocalPrescription = Omit<Prescription, "medicines"> & { medicines: LocalMedicine[] };
const localMedicines = (rows: Medicine[]): LocalMedicine[] =>
  rows.map((m) => ({ ...m, _uid: uid() }));
const emptyMed = (): LocalMedicine => ({
  _uid: uid(),
  name: "",
  generic_name: "",
  manufacturer: "",
  dosage_form: "",
  strength: "",
  dose: "",
  duration: "",
  instruction: "",
});
const DOSES = ["১+০+১ টি", "১+১+১ টি", "০+০+১ টি", "০+১+০ টি", "১+০+০ টি", "১/২+০+১/২ টি"];
const INSTRUCTIONS = [
  "খাওয়ার পরে",
  "খাওয়ার আগে",
  "ঘুমানোর আগে",
  "ঘুম না হলে খাবেন",
  "সকালে খালি পেটে",
  "প্রয়োজনে",
];
const DURATIONS = ["চলবে", "৭ দিন", "১৪ দিন", "১ মাস", "২ মাস", "৩ মাস"];

function MedicinePicker({ onPick }: { onPick: (m: OfflineMedicine) => void }) {
  const [list, setList] = useState<OfflineMedicine[]>([]);
  const [term, setTerm] = useState("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true;
    loadMedicines()
      .then((rows) => {
        if (active) setList(rows);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(term), 120);
    return () => window.clearTimeout(timer);
  }, [term]);
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, []);
  const hits = useMemo(() => searchMedicineList(list, query), [list, query]);
  return (
    <div
      ref={container}
      className="relative"
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpen(false);
      }}
    >
      <input
        aria-label="Search medicine catalogue"
        onFocus={() => setOpen(true)}
        value={term}
        onChange={(e) => {
          setTerm(e.target.value);
          setOpen(true);
        }}
        placeholder={
          failed
            ? "Medicine search unavailable — add medicines by hand below"
            : list.length
              ? `Search ${list.length.toLocaleString()} medicines (e.g. napa)`
              : "Loading medicines…"
        }
        className={input}
      />
      {open && hits.length ? (
        <div className="absolute z-30 mt-1 max-h-72 w-full overflow-auto rounded-md border bg-popover shadow-lg">
          {hits.map((m, i) => (
            <button
              type="button"
              key={i}
              onClick={() => {
                onPick(m);
                setTerm("");
                setQuery("");
                setOpen(false);
              }}
              className="block w-full px-3 py-2 text-left text-sm hover:bg-accent"
            >
              <span className="font-medium">{m.brand}</span>{" "}
              <span className="text-muted-foreground">
                {m.strength} {m.form}
              </span>
              <div className="text-xs text-muted-foreground">
                {m.generic} · {m.maker}
              </div>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function OfflinePatientLookup({
  onPick,
}: {
  onPick: (row: Prescription, copyMeds: boolean) => void;
}) {
  const [term, setTerm] = useState("");
  const [hits, setHits] = useState<Prescription[]>([]);
  useEffect(() => {
    const q = term.trim().toLowerCase();
    if (!q) {
      setHits([]);
      return;
    }
    let alive = true;
    db.prescriptions
      .orderBy("created_at")
      .reverse()
      .toArray()
      .then((all) => {
        if (!alive) return;
        const matched: Prescription[] = [];
        const seen = new Set<string>();
        for (const r of all) {
          if (
            ![r.patient_name, r.mobile, r.patient_id].some((v) =>
              (v ?? "").toLowerCase().includes(q),
            )
          )
            continue;
          const k = r.mobile?.trim() || r.patient_name.trim().toLowerCase();
          if (seen.has(k)) continue;
          seen.add(k);
          matched.push(r);
          if (matched.length >= 6) break;
        }
        setHits(matched);
      });
    return () => {
      alive = false;
    };
  }, [term]);

  return (
    <div className="col-span-2 sm:col-span-3 space-y-1.5">
      <div className="relative">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <input
          value={term}
          aria-label="Search past patient by name, mobile, or ID"
          onChange={(e) => setTerm(e.target.value)}
          placeholder="Search past patient by name, mobile, or ID…"
          className={`${input} pl-9`}
        />
      </div>
      {hits.length > 0 ? (
        <div className="divide-y rounded-md border bg-background text-sm">
          {hits.map((h) => (
            <div key={h.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <div className="min-w-0">
                <div className="truncate font-medium">{h.patient_name}</div>
                <div className="text-xs text-muted-foreground">
                  {[h.age, h.sex, h.mobile, formatRxDate(h.visit_date)].filter(Boolean).join(" · ")}
                </div>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  className="rounded border px-2 py-1 text-xs hover:bg-accent"
                  onClick={() => {
                    onPick(h, false);
                    setTerm("");
                  }}
                >
                  Fill patient
                </button>
                {h.medicines?.length ? (
                  <button
                    type="button"
                    className="rounded border px-2 py-1 text-xs font-medium text-primary hover:bg-accent"
                    onClick={() => {
                      onPick(h, true);
                      setTerm("");
                    }}
                  >
                    + Same meds
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function RxEditor({
  id,
  from,
  copyMeds,
  go,
  onSaved,
  setDirty,
}: {
  id?: string;
  from?: string;
  copyMeds?: boolean;
  go: (v: View) => void;
  onSaved: (id: string) => void;
  setDirty: (dirty: boolean) => void;
}) {
  const [doctor, setDoctor] = useState<DoctorProfile | null>(null);
  const [showMetaOverride, setShowMetaOverride] = useState<boolean | null>(null);
  const [showMobilePreview, setShowMobilePreview] = useState(false);
  const [rx, setRx] = useState<LocalPrescription>(() => ({
    id: uid(),
    user_id: "local",
    patient_name: "",
    age: "",
    sex: "",
    mobile: "",
    weight: "",
    patient_id: generatePatientId(),
    visit_date: format(new Date(), "yyyy-MM-dd"),
    cc: "",
    oe_notes: "",
    bp: "",
    pulse: "",
    temp: "",
    inv: "",
    diagnosis: "",
    drug_history: "",
    medicines: [],
    advice: "",
    followup_days: "",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }));
  useEffect(() => {
    loadDoctor().then(setDoctor);
    const src = id ?? from;
    if (src)
      db.prescriptions.get(src).then((r) => {
        if (!r) return;
        if (id) {
          setRx({ ...r, medicines: localMedicines(r.medicines) });
          if (r.branding_snapshot) setDoctor(r.branding_snapshot as DoctorProfile);
        } else {
          setRx((cur) => ({
            ...cur,
            patient_name: r.patient_name,
            age: r.age,
            sex: r.sex,
            mobile: r.mobile,
            weight: r.weight,
            patient_id: r.patient_id || generatePatientId(),
            medicines: copyMeds ? localMedicines(r.medicines) : [],
          }));
        }
      });
  }, [id, from, copyMeds]);
  const set = <K extends keyof LocalPrescription>(k: K, v: LocalPrescription[K]) => {
    setDirty(true);
    setRx((r) => ({ ...r, [k]: v }));
  };
  const setMed = (i: number, patch: Partial<Medicine>) =>
    set(
      "medicines",
      rx.medicines.map((m, j) => (j === i ? { ...m, ...patch } : m)),
    );
  const showMedMeta = (showMetaOverride ?? doctor?.show_generic_manufacturer ?? true) !== false;
  const save = async () => {
    if (!rx.patient_name.trim()) return toast.error("Enter the patient's name");
    const snapshot =
      doctor && showMetaOverride !== null
        ? { ...doctor, show_generic_manufacturer: showMetaOverride }
        : doctor;
    const row = {
      ...rx,
      medicines: rx.medicines.filter((m) => m.name.trim()).map(({ _uid, ...medicine }) => medicine),
      updated_at: new Date().toISOString(),
      branding_snapshot: snapshot,
    };
    await db.prescriptions.put(row);
    toast.success("Saved");
    setDirty(false);
    onSaved(row.id);
  };
  const field = (label: string, k: keyof Prescription, area = false) => (
    <label className="block text-sm">
      {label}
      {area ? (
        <textarea
          rows={3}
          value={(rx[k] as string) ?? ""}
          onChange={(e) => set(k, e.target.value as never)}
          className={`${input} mt-1`}
        />
      ) : (
        <input
          value={(rx[k] as string) ?? ""}
          onChange={(e) => set(k, e.target.value as never)}
          className={`${input} mt-1`}
        />
      )}
    </label>
  );
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
      <div className="space-y-4">
        <div className="no-print flex items-center justify-between gap-2">
          <button type="button" className={btn} onClick={() => go({ name: "list" })}>
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
          {doctor ? (
            <button
              type="button"
              className={`${btn} lg:hidden`}
              onClick={() => setShowMobilePreview((v) => !v)}
            >
              {showMobilePreview ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              {showMobilePreview ? "Hide preview" : "Live preview"}
            </button>
          ) : null}
        </div>
        {showMobilePreview && doctor ? (
          <div className="no-print overflow-hidden rounded-lg border bg-muted/40 p-1 lg:hidden">
            <ScaledPadFrame maxScale={0.85}>
              <PrescriptionPad doctor={doctor} showGenericManufacturer={showMedMeta} rx={rx} />
            </ScaledPadFrame>
          </div>
        ) : null}
        <section className="grid grid-cols-2 gap-3 rounded-lg border bg-card p-4 sm:grid-cols-3">
          {!id ? (
            <OfflinePatientLookup
              onPick={(prev, repeatMeds) => {
                setDirty(true);
                setRx((cur) => ({
                  ...cur,
                  patient_name: prev.patient_name,
                  age: prev.age ?? "",
                  sex: prev.sex ?? "",
                  mobile: prev.mobile ?? "",
                  weight: prev.weight ?? "",
                  patient_id: prev.patient_id || generatePatientId(),
                  medicines: repeatMeds ? localMedicines(prev.medicines) : cur.medicines,
                }));
                toast.success(`Loaded ${prev.patient_name}`);
              }}
            />
          ) : null}
          <div className="col-span-2 sm:col-span-3">{field("Patient name", "patient_name")}</div>
          {field("Age", "age")}
          <label className="block text-sm">
            Sex
            <select
              value={rx.sex ?? ""}
              onChange={(e) => set("sex", e.target.value)}
              className={`${input} mt-1`}
            >
              <option value="">—</option>
              <option>M</option>
              <option>F</option>
              <option>Other</option>
            </select>
          </label>
          {field("Mobile", "mobile")}
          {field("Weight", "weight")}
          <label className="block text-sm">
            Date
            <input
              type="date"
              value={rx.visit_date}
              onChange={(e) => set("visit_date", e.target.value)}
              className={`${input} mt-1`}
            />
          </label>
        </section>
        <section className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-3">
          {field("BP", "bp")}
          {field("Pulse", "pulse")}
          {field("Temp", "temp")}
          <div className="sm:col-span-3 grid gap-3 sm:grid-cols-2">
            {field("Chief complaints (C/C)", "cc", true)}
            {field("Diagnosis (Dx)", "diagnosis", true)}
            {field("Examination notes", "oe_notes", true)}
            {field("Investigations (Inv)", "inv", true)}
            {field("Drug history (D/H)", "drug_history", true)}
            <div>
              {field("Advice", "advice", true)}
              <AdvicePickerCore value={rx.advice ?? ""} onChange={(v) => set("advice", v)} />
            </div>
          </div>
        </section>
        <section className="space-y-3 rounded-lg border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-medium">
              <RxSymbol size={18} />
              <span>Medicines</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={showMedMeta}
              onClick={() => setShowMetaOverride(!showMedMeta)}
              className={`rounded-full border px-3 py-1 text-xs font-medium ${
                showMedMeta
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-background text-muted-foreground"
              }`}
            >
              Generic &amp; Company: {showMedMeta ? "ON" : "OFF"}
            </button>
          </div>
          <MedicinePicker
            onPick={(m) =>
              set("medicines", [
                ...rx.medicines,
                {
                  ...emptyMed(),
                  name: m.brand,
                  generic_name: m.generic,
                  manufacturer: m.maker,
                  strength: m.strength,
                  dosage_form: m.form,
                },
              ])
            }
          />
          {rx.medicines.map((m, i) => (
            <div key={m._uid} className="space-y-2 rounded-md border p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <input
                    value={m.name}
                    aria-label="Medicine name"
                    onChange={(e) => setMed(i, { name: e.target.value })}
                    className="w-full rounded bg-transparent px-1 font-medium focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                  <div className="text-xs text-muted-foreground">
                    {[m.strength, m.dosage_form, m.generic_name, m.manufacturer]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    set(
                      "medicines",
                      rx.medicines.filter((_, j) => j !== i),
                    )
                  }
                  className="text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                <input
                  value={m.dose}
                  aria-label="Dose"
                  onChange={(e) => setMed(i, { dose: e.target.value })}
                  placeholder="Dose"
                  className={`${input} font-bn`}
                />
                <input
                  value={m.instruction}
                  aria-label="Instruction"
                  onChange={(e) => setMed(i, { instruction: e.target.value })}
                  placeholder="Instruction"
                  className={`${input} font-bn`}
                />
                <input
                  value={m.duration}
                  aria-label="Duration"
                  onChange={(e) => setMed(i, { duration: e.target.value })}
                  placeholder="Duration"
                  className={`${input} font-bn`}
                />
              </div>
              <div className="flex flex-wrap gap-1 font-bn text-xs">
                {DOSES.map((d) => (
                  <Chip key={d} on={m.dose === d} onClick={() => setMed(i, { dose: d })}>
                    {d}
                  </Chip>
                ))}
                {INSTRUCTIONS.map((d) => (
                  <Chip
                    key={d}
                    on={m.instruction === d}
                    onClick={() => setMed(i, { instruction: d })}
                  >
                    {d}
                  </Chip>
                ))}
                {DURATIONS.map((d) => (
                  <Chip key={d} on={m.duration === d} onClick={() => setMed(i, { duration: d })}>
                    {d}
                  </Chip>
                ))}
              </div>
            </div>
          ))}
          <button
            type="button"
            className={btn}
            onClick={() => set("medicines", [...rx.medicines, emptyMed()])}
          >
            <Plus className="h-4 w-4" /> Add a medicine by hand
          </button>
        </section>
        <section className="rounded-lg border bg-card p-4">
          {field("Follow-up after (days)", "followup_days")}
        </section>
        <button type="button" onClick={save} className={`${primary} w-full`}>
          <Save className="h-4 w-4" /> Save prescription
        </button>
      </div>
      <div className="hidden overflow-hidden lg:block" style={{ width: "105mm" }}>
        {doctor ? (
          <ScaledPadFrame maxScale={0.52} className="rounded-lg border bg-muted/40 p-1">
            <PrescriptionPad doctor={doctor} showGenericManufacturer={showMedMeta} rx={rx} />
          </ScaledPadFrame>
        ) : null}
      </div>
    </div>
  );
}

function Chip({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-2.5 py-1 ${on ? "border-primary bg-primary text-primary-foreground" : "bg-background"}`}
    >
      {children}
    </button>
  );
}

function RxView({ id, go }: { id: string; go: (v: View) => void }) {
  const [rx, setRx] = useState<Prescription | null>(null);
  const [doctor, setDoctor] = useState<DoctorProfile | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [showMetaOverride, setShowMetaOverride] = useState<boolean | null>(null);
  const [fitWidth, setFitWidth] = useState(true);
  const rxName = rx?.patient_name;
  const savePdf = useCallback(
    async (askWhere: boolean) => {
      if (!rxName) return;
      setPdfBusy(true);
      try {
        const where = await savePrescriptionPdf(`Rx-${rxName}`, askWhere ? "open" : "share");
        if (where !== "Cancelled")
          toast.success(askWhere ? `PDF saved: ${where}` : `PDF ready: ${where}`);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Could not make PDF");
      } finally {
        setPdfBusy(false);
      }
    },
    [rxName],
  );
  const printNow = useCallback(async () => {
    if (!rxName) return;
    try {
      await printPage(`Rx-${rxName}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not print");
    }
  }, [rxName]);
  // The Windows menu bar (Ctrl+P, Ctrl+S, Ctrl+Shift+S) reaches the open prescription.
  useEffect(() => {
    const w = window as unknown as { __rxRxActions?: Record<string, () => void> };
    if (!rxName) {
      delete w.__rxRxActions;
      return;
    }
    w.__rxRxActions = {
      print: () => void printNow(),
      "save-pdf": () => void savePdf(false),
      "save-pdf-as": () => void savePdf(true),
    };
    return () => {
      delete w.__rxRxActions;
    };
  }, [rxName, printNow, savePdf]);
  useEffect(() => {
    let active = true;
    setLoaded(false);
    (async () => {
      const r = (await db.prescriptions.get(id)) ?? null;
      const profile = (r?.branding_snapshot as DoctorProfile | null) ?? (await loadDoctor());
      if (active) {
        setRx(r);
        setDoctor(profile);
      }
    })()
      .catch(() => {
        if (active) {
          setRx(null);
          toast.error("Could not load prescription");
        }
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [id]);
  if (!loaded) return <div className="text-muted-foreground">Loading…</div>;
  if (!rx || !doctor)
    return (
      <div className="space-y-3 rounded-lg border bg-card p-4">
        <p>Prescription not found</p>
        <button type="button" className={btn} onClick={() => go({ name: "list" })}>
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
      </div>
    );
  const showMedMeta = (showMetaOverride ?? doctor.show_generic_manufacturer ?? true) !== false;
  const pad = <PrescriptionPad doctor={doctor} showGenericManufacturer={showMedMeta} rx={rx} />;
  return (
    <div className="space-y-3">
      <div className="no-print flex flex-wrap gap-2">
        <button type="button" className={btn} onClick={() => go({ name: "list" })}>
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        <button type="button" className={btn} onClick={() => go({ name: "edit", id })}>
          <Pencil className="h-4 w-4" /> Edit
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => go({ name: "edit", from: id, copyMeds: false })}
        >
          <Plus className="h-4 w-4" /> New Rx for patient
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => go({ name: "edit", from: id, copyMeds: true })}
        >
          <Repeat className="h-4 w-4" /> Repeat meds
        </button>
        <button
          type="button"
          role="switch"
          aria-checked={showMedMeta}
          className={btn}
          onClick={() => setShowMetaOverride(!showMedMeta)}
        >
          Generic &amp; Company: <strong>{showMedMeta ? "ON" : "OFF"}</strong>
        </button>
        <button
          type="button"
          className={btn}
          onClick={async () => {
            if (await askConfirm("Delete this prescription?")) {
              await db.prescriptions.delete(id);
              await markPrescriptionDeleted(id);
              go({ name: "list" });
            }
          }}
        >
          <Trash2 className="h-4 w-4" /> Delete
        </button>
        <button type="button" className={btn} onClick={() => setFitWidth((v) => !v)}>
          {fitWidth ? "Zoom 100%" : "Fit page"}
        </button>
        <button type="button" className={primary} onClick={() => void printNow()}>
          <Printer className="h-4 w-4" /> Print
        </button>
        <button
          type="button"
          className={primary}
          disabled={pdfBusy}
          onClick={() => void savePdf(false)}
        >
          <FileDown className="h-4 w-4" /> {pdfBusy ? "Making PDF…" : "Save as PDF"}
        </button>
        <button type="button" className={btn} disabled={pdfBusy} onClick={() => void savePdf(true)}>
          <Save className="h-4 w-4" /> Save as…
        </button>
      </div>
      <ScaledPadFrame fitWidth={fitWidth} className="rounded-lg border bg-muted p-2">
        {pad}
      </ScaledPadFrame>
      {createPortal(<div className="rx-print-portal">{pad}</div>, document.body)}
    </div>
  );
}

function DirectoryPicker({
  count,
  onPick,
}: {
  count: number | null;
  onPick: (row: DirectoryEntry) => void;
}) {
  const [term, setTerm] = useState("");
  const [rows, setRows] = useState<DirectoryEntry[]>([]);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const boxRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const q = term.trim();
    if (!q) {
      setRows([]);
      setOpen(false);
      return;
    }
    let live = true;
    setSearching(true);
    searchDirectory(q, 8)
      .then((found) => {
        if (!live) return;
        setRows(found);
        setOpen(true);
        setSearching(false);
      })
      .catch(() => {
        if (!live) return;
        setRows([]);
        setSearching(false);
      });
    return () => {
      live = false;
    };
  }, [term]);
  const close = () => {
    setTerm("");
    setRows([]);
    setOpen(false);
    boxRef.current?.focus();
  };
  return (
    <div className="rounded-md border bg-muted/30 p-3 sm:col-span-2">
      <label className="block text-sm">
        Find your clinic or hospital in the directory
        {count ? ` (${count.toLocaleString()} listed)` : ""}
        <div className="relative mt-1">
          <input
            ref={boxRef}
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") close();
            }}
            placeholder="e.g. Niramoy Clinic"
            role="combobox"
            aria-expanded={open}
            aria-controls="directory-results"
            aria-autocomplete="list"
            className={input}
          />
          {searching ? (
            <span className="absolute right-3 top-2.5 text-xs text-muted-foreground">
              Searching…
            </span>
          ) : null}
          {open ? (
            <ul
              id="directory-results"
              role="listbox"
              className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-md border bg-card shadow-lg"
            >
              {rows.length ? (
                rows.map((row) => (
                  <li key={row.id} role="option" aria-selected={false}>
                    <button
                      type="button"
                      className="flex w-full flex-col items-start gap-0.5 px-3 py-2 text-left text-sm hover:bg-muted"
                      onClick={() => {
                        onPick(row);
                        close();
                      }}
                    >
                      <span className="font-medium">{row.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {[row.kind, row.address].filter(Boolean).join(" · ")}
                      </span>
                    </button>
                  </li>
                ))
              ) : (
                <li className="px-3 py-2 text-sm text-muted-foreground">
                  No clinic or hospital matches that name.
                </li>
              )}
            </ul>
          ) : null}
        </div>
      </label>
      <p className="mt-1 text-xs text-muted-foreground">
        Picking one fills the English name, address and phone. Bangla is filled too when the
        directory knows that name, otherwise your Bangla stays as you typed it.
      </p>
    </div>
  );
}

function SettingsPage({
  license,
  device,
  go,
  onLogout,
  setDirty,
  setLicense,
}: {
  license: LicenseInfo;
  device: string;
  go: (v: View) => void;
  onLogout: () => void;
  setDirty: (dirty: boolean) => void;
  setLicense: (l: LicenseInfo | null) => void;
}) {
  const [doc, setDoc] = useState<DoctorProfile | null>(null);
  const [backupPass, setBackupPass] = useState("");
  const [directoryCount, setDirectoryCount] = useState<number | null>(null);
  const [checkingLicense, setCheckingLicense] = useState(false);
  useEffect(() => {
    loadDoctor().then(setDoc);
    // A pull from Owner sign-in rewrites the stored profile; pick it up live.
    const onProfileUpdated = () => {
      loadDoctor().then(setDoc);
    };
    window.addEventListener("rxpad:profile-updated", onProfileUpdated);
    return () => window.removeEventListener("rxpad:profile-updated", onProfileUpdated);
  }, []);
  useEffect(() => {
    loadBundledDirectory()
      .then((n) => setDirectoryCount(n))
      .catch(() => setDirectoryCount(0));
  }, []);
  if (!doc) return null;
  const set = (k: keyof DoctorProfile, v: unknown) => {
    setDirty(true);
    setDoc((d) => (d ? { ...d, [k]: v } : d));
  };
  const f = (
    label: string,
    k: keyof DoctorProfile,
    opts: { area?: boolean; bn?: boolean } = {},
  ) => {
    return (
      <label className="block text-sm">
        <span className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
          {label}
        </span>
        {opts.area ? (
          <textarea
            rows={2}
            value={(doc[k] as string) ?? ""}
            onChange={(e) => set(k, e.target.value)}
            className={`mt-1 ${input} ${opts.bn ? "font-bn" : ""}`}
          />
        ) : (
          <input
            value={(doc[k] as string) ?? ""}
            onChange={(e) => set(k, e.target.value)}
            className={`mt-1 ${input} ${opts.bn ? "font-bn" : ""}`}
          />
        )}
      </label>
    );
  };
  const compactImageDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        const max = 512;
        const scale = Math.min(max / img.width, max / img.height, 1);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("canvas unavailable"));
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/png"));
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Could not read image"));
        reader.readAsDataURL(file);
      };
      img.src = url;
    });

  const pickImage =
    (k: "logo_url" | "watermark_url") => async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;
      if (file.size > 4 * 1024 * 1024) return toast.error("Image must be under 4 MB");
      try {
        const dataUrl = await compactImageDataUrl(file);
        setDirty(true);
        setDoc((d) =>
          d
            ? {
                ...d,
                [k]: dataUrl,
                ...(k === "watermark_url" ? { watermark: "custom" } : {}),
              }
            : d,
        );
      } catch {
        toast.error("Could not load that image");
      }
    };
  const save = async () => {
    await setKv("doctor", doc);
    setDirty(false);
    toast.success("Profile saved");
  };
  const backup = async () => {
    try {
      const plain = await exportBackup();
      const ext = backupPass.trim() ? "rxbak" : "json";
      const text = backupPass.trim() ? await encryptBackup(plain, backupPass.trim()) : plain;
      const where = await saveTextFile(
        `rxpad-backup-${format(new Date(), "yyyy-MM-dd-HHmm")}.${ext}`,
        text,
      );
      if (where.startsWith("Could not save")) toast.error(where);
      else toast.success(`Backup saved: ${where}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Backup failed");
    }
  };
  const restore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow picking the same file again
    if (!file) return;
    if (
      !(await askConfirm(
        "Restore backup? This may replace saved data and unsaved profile changes.",
      ))
    )
      return;
    try {
      const text = await file.text();
      const n = await importBackup(await decryptBackup(text, backupPass.trim()));
      toast.success(`Restored ${n} prescriptions`);
      setDoc(await loadDoctor());
      setDirty(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Restore failed");
    }
  };
  const importPack = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const signed = JSON.parse(await file.text());
      const n = await importDirectoryPack(signed, LICENSE_PUBLIC_KEY);
      toast.success(`Directory imported: ${n} entries`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Data pack import failed");
    }
  };
  return (
    <div className="space-y-4">
      <div className="no-print">
        <button type="button" className={btn} onClick={() => go({ name: "list" })}>
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
      </div>
      <section className="rounded-lg border bg-card p-4">
        <h2 className="mb-2 font-semibold">Account &amp; cloud sync</h2>
        <OwnerSignIn
          device={device}
          onActivated={(l) => setLicense(l)}
          onRevoked={async () => {
            await deactivate();
            setLicense(null);
          }}
        />
      </section>
      <section className="space-y-4 rounded-lg border bg-card p-4">
        <h2 className="font-semibold">Pad layout, chamber type &amp; medicine display</h2>
        <div>
          <div className="mb-1.5 text-xs font-medium text-muted-foreground">Chamber setup</div>
          <div className="grid gap-2 sm:grid-cols-2">
            {(
              [
                {
                  id: "clinic" as PracticeMode,
                  title: "Hospital / Clinic Chamber",
                  desc: "Shows third-party hospital or clinic branding, logo & tagline.",
                },
                {
                  id: "personal" as PracticeMode,
                  title: "Personal Chamber (Independent)",
                  desc: "No third-party clinic branding — focuses on doctor description & personal chamber.",
                },
              ] as const
            ).map((mode) => {
              const active = (doc.practice_mode ?? "clinic") === mode.id;
              return (
                <button
                  type="button"
                  key={mode.id}
                  onClick={() => set("practice_mode", mode.id)}
                  className={`rounded-md border p-3 text-left transition ${
                    active
                      ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                      : "hover:bg-muted/50"
                  }`}
                >
                  <div className="text-sm font-semibold">{mode.title}</div>
                  <div className="mt-0.5 text-xs text-muted-foreground">{mode.desc}</div>
                </button>
              );
            })}
          </div>
        </div>
        <div>
          <div className="mb-1.5 text-xs font-medium text-muted-foreground">
            Prescription pad design
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {PAD_DESIGNS.map((design) => {
              const active = (doc.pad_design ?? "classic") === design.id;
              return (
                <button
                  type="button"
                  key={design.id}
                  onClick={() => set("pad_design", design.id as PadDesign)}
                  className={`rounded-md border p-2.5 text-left transition ${
                    active
                      ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                      : "hover:bg-muted/50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{design.name}</span>
                    {active ? <Check className="h-3.5 w-3.5 text-primary" /> : null}
                  </div>
                  <div className="mt-0.5 text-xs text-muted-foreground">{design.tagline}</div>
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-md border bg-muted/30 px-3 py-2.5">
          <div>
            <div className="text-sm font-medium">Show generic &amp; manufacturer names</div>
            <div className="text-xs text-muted-foreground">
              Prints generic compound and pharmaceutical company below each brand name on
              prescriptions.
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={doc.show_generic_manufacturer !== false}
            onClick={() =>
              set("show_generic_manufacturer", doc.show_generic_manufacturer === false)
            }
            className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
              doc.show_generic_manufacturer !== false
                ? "bg-primary text-primary-foreground"
                : "border bg-background text-muted-foreground"
            }`}
          >
            {doc.show_generic_manufacturer !== false ? "ON" : "OFF"}
          </button>
        </div>
        <div className="border-t pt-3">
          <FontPicker
            bnFont={doc.bn_font}
            enFont={doc.en_font}
            onChangeBn={(id) => set("bn_font", id)}
            onChangeEn={(id) => set("en_font", id)}
          />
        </div>
      </section>
      <section className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">Doctor</h2>
        {f("Name — English", "name_en")}
        {f("Name — Bangla", "name_bn", { bn: true })}
        {f("Degrees — English", "degrees_en", { area: true })}
        {f("Degrees — Bangla", "degrees_bn", { area: true, bn: true })}
        {f("Specialty — English", "specialty_en")}
        {f("Specialty — Bangla", "specialty_bn", { bn: true })}
        {f("Hospital — English", "hospital_en")}
        {f("Hospital — Bangla", "hospital_bn", { bn: true })}
        {f("Personal description / bio — English (optional)", "doctor_description_en", {
          area: true,
        })}
        {f("Personal description / bio — Bangla (optional)", "doctor_description_bn", {
          area: true,
          bn: true,
        })}
        {f("BMDC number", "bmdc_no")}
        {f("Follow-up text (Bangla)", "followup_text_bn", { bn: true })}
      </section>
      <section className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">
          {doc.practice_mode === "personal" ? "Personal chamber & footer" : "Clinic & footer"}
        </h2>
        {doc.practice_mode !== "personal" ? (
          <DirectoryPicker
            count={directoryCount}
            onPick={(row) => {
              setDirty(true);
              let banglaName = false;
              setDoc((d) => {
                if (!d) return d;
                const applied = clinicFieldsFromDirectory(d, row);
                banglaName = applied.banglaName;
                return { ...d, ...applied.fields };
              });
              toast.success(`${row.name} applied`, {
                description: banglaName
                  ? "English and Bangla filled."
                  : "No Bangla in the directory for this name, so the Bangla field was left as it was.",
              });
            }}
          />
        ) : null}
        {f(
          doc.practice_mode === "personal"
            ? 'Chamber label — Bangla (optional — prints "চেম্বারঃ" if blank)'
            : "Clinic name — Bangla",
          "chamber_name_bn",
          { bn: true },
        )}
        {doc.practice_mode !== "personal" ? f("Clinic name — English", "clinic_name_en") : null}
        {doc.practice_mode !== "personal"
          ? f("Tagline — Bangla", "clinic_tagline_bn", { bn: true })
          : null}
        {doc.practice_mode !== "personal" ? f("Tagline — English", "clinic_tagline_en") : null}
        {f("Chamber address — Bangla", "chamber_address_bn", { area: true, bn: true })}
        {doc.practice_mode !== "personal"
          ? f("Address — English", "clinic_address_en", { area: true })
          : null}
        {f("Appointment phone", "appointment_phone")}
        {f("Chamber mobile", "chamber_mobile")}
        {f("Visiting hours (Bangla)", "visit_time_bn", { bn: true })}
        {f("Off day (Bangla)", "off_day_bn", { bn: true })}
        {doc.practice_mode !== "personal" ? f("Email", "clinic_email") : null}
        {doc.practice_mode !== "personal" ? f("Website", "clinic_website") : null}
        {f("Second chamber name — Bangla", "chamber2_name_bn", { bn: true })}
        {f("Second chamber mobile", "chamber2_mobile")}
        {f("Second chamber address — Bangla", "chamber2_address_bn", { area: true, bn: true })}
        {f("Second chamber visiting hours — Bangla", "chamber2_visit_time_bn", { bn: true })}
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={doc.show_doctor_in_footer ?? false}
            onChange={(e) => set("show_doctor_in_footer", e.target.checked)}
          />{" "}
          Show doctor’s name in footer
        </label>
        {f("Rx bottom instruction note (Bangla — prints inside Rx)", "footer_note_bn", {
          bn: true,
        })}
        <label className="block text-sm">
          Brand colour
          <input
            type="color"
            value={doc.brand_color ?? "#315E7A"}
            onChange={(e) => set("brand_color", e.target.value)}
            className="mt-1 h-10 w-full rounded-md border"
          />
        </label>
        <label className="block text-sm">
          Clinic logo (PNG/JPG)
          <input
            type="file"
            accept="image/*"
            onChange={pickImage("logo_url")}
            className="mt-1 block text-sm"
          />
          {doc.logo_url ? (
            <span className="mt-1 flex items-center gap-2">
              <img src={doc.logo_url} alt="" className="h-10" />
              <button
                type="button"
                className="text-xs text-destructive"
                onClick={() => set("logo_url", null)}
              >
                Remove
              </button>
            </span>
          ) : null}
        </label>
        <label className="block text-sm">
          Watermark
          <select
            value={doc.watermark ?? "none"}
            onChange={(e) => set("watermark", e.target.value)}
            className={`${input} mt-1`}
          >
            {WATERMARK_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
            {doc.watermark_url ? <option value="custom">My uploaded image</option> : null}
          </select>
          <input
            type="file"
            accept="image/png"
            onChange={pickImage("watermark_url")}
            className="mt-1 block text-sm"
          />
        </label>
        <button type="button" onClick={save} className={`${primary} sm:col-span-2`}>
          <Save className="h-4 w-4" /> Save profile
        </button>
      </section>
      <section className="space-y-3 rounded-lg border bg-card p-4">
        <h2 className="font-semibold">Backup</h2>
        <label className="block text-sm">
          Backup passphrase (optional)
          <input
            type="password"
            value={backupPass}
            onChange={(e) => setBackupPass(e.target.value)}
            placeholder="Leave empty for a plain .json backup"
            className={`${input} mt-1`}
          />
          <span className="text-xs text-muted-foreground">
            With a passphrase the backup is saved encrypted as .rxbak — the same passphrase is
            needed to restore it.
          </span>
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={backup} className={btn}>
            <Download className="h-4 w-4" /> Save backup file
          </button>
          <label className={`${btn} cursor-pointer`}>
            <Upload className="h-4 w-4" /> Restore from backup
            <input
              type="file"
              accept="application/json,.json,.rxbak"
              onChange={restore}
              className="hidden"
            />
          </label>
        </div>
      </section>
      <section className="space-y-2 rounded-lg border bg-card p-4">
        <h2 className="font-semibold">Data packs</h2>
        <p className="text-sm text-muted-foreground" data-testid="directory-status">
          Clinic directory:{" "}
          {directoryCount === null
            ? "loading…"
            : `${directoryCount.toLocaleString()} hospitals & clinics`}{" "}
          — ships with the app, no import needed.
        </p>
        <p className="text-sm text-muted-foreground">
          Import a publisher-signed pack to refresh the offline medicine list or doctor directory.
        </p>
        <label className={`${btn} cursor-pointer`}>
          <Upload className="h-4 w-4" /> Import data pack
          <input
            type="file"
            accept="application/json,.json"
            onChange={importPack}
            className="hidden"
          />
        </label>
      </section>
      <section className="space-y-2 rounded-lg border bg-card p-4 text-sm">
        <h2 className="font-semibold">License</h2>
        <div>
          Device Code: <span className="font-mono">{deviceLabel(device)}</span>
        </div>
        <div>
          Access: {license.plan === "admin" ? "Admin (master)" : "Clinic"} · Valid until:{" "}
          {license.expiresOn ?? "Lifetime"}
        </div>
        {license.plan === "admin" ? (
          <button
            type="button"
            className={btn}
            onClick={() => {
              openSite(ONLINE_SIGN_IN_URL);
            }}
          >
            <Globe className="h-4 w-4" /> Open online version
          </button>
        ) : null}
        <button
          type="button"
          className={btn}
          disabled={checkingLicense}
          onClick={async () => {
            setCheckingLicense(true);
            try {
              const state = await licenseStatus(device);
              if (!state) {
                toast.error("Could not reach the server — check the internet and try again");
              } else if (state.status === "revoked") {
                await deactivate();
                toast.error(LICENSE_REVOKED_MESSAGE);
                setLicense(null);
              } else {
                toast.success(
                  state.status === "active"
                    ? "License is active on the server"
                    : state.status === "expired"
                      ? "The server says this license has expired"
                      : "The server has no license for this device",
                );
              }
            } finally {
              setCheckingLicense(false);
            }
          }}
        >
          <RefreshCw className="h-4 w-4" />
          {checkingLicense ? "Checking…" : "Check license status"}
        </button>
        <button
          type="button"
          onClick={() => {
            void askConfirm(
              "Remove the license from this device and discard unsaved changes?",
            ).then((ok) => {
              if (ok) {
                setDirty(false);
                onLogout();
              }
            });
          }}
          className="block text-xs text-destructive"
        >
          Remove license from this device
        </button>
      </section>
    </div>
  );
}
