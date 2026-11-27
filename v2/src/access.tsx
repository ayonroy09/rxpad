import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  formatDevice,
  verifyLicense,
  type LicenseInfo,
} from "./license";
import { LICENSE_PUBLIC_KEY } from "./license-public-key";
import { supabase, masterLoginConfigured } from "./supabase";
import { syncProfileWithServer } from "./profile-sync";
import { licenseDeviceForAccount } from "./online-license";

type AccessStatus = "checking" | "locked" | "licensed" | "master";

interface AccessValue {
  status: AccessStatus;
  license: LicenseInfo | null;
  deviceLabel: string;
  activate: (key: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  signIn: (
    username: string,
    password: string,
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  lock: () => void;
  checking: boolean;
}

const AccessContext = createContext<AccessValue | null>(null);

function deviceHex(): string {
  try {
    const saved = localStorage.getItem("rx2.device");
    if (saved && /^[0-9A-F]{8}$/.test(saved)) return saved;
    const bytes = new Uint8Array(4);
    crypto.getRandomValues(bytes);
    const hex = Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
    localStorage.setItem("rx2.device", hex);
    return hex;
  } catch {
    return "00000000";
  }
}

function savedLicense(): LicenseInfo | null {
  try {
    const raw = localStorage.getItem("rx2.license");
    if (!raw) return null;
    const info = JSON.parse(raw) as LicenseInfo;
    if (info.expiresOn && Date.now() > Date.parse(info.expiresOn) + 86_400_000) return null;
    return info;
  } catch {
    return null;
  }
}

function rememberLicense(info: LicenseInfo) {
  try {
    localStorage.setItem("rx2.license", JSON.stringify(info));
  } catch {
    /* storage unavailable: keep working this session */
  }
}

export function AccessProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AccessStatus>("checking");
  const [license, setLicense] = useState<LicenseInfo | null>(null);
  const [checking, setChecking] = useState(true);
  const [deviceLabel, setDeviceLabel] = useState("");

  useEffect(() => {
    setDeviceLabel(formatDevice(deviceHex()));
    let cancelled = false;
    const stored = savedLicense();
    if (stored) {
      setLicense(stored);
      setStatus("licensed");
      setChecking(false);
      return;
    }
    if (!supabase) {
      setStatus("locked");
      setChecking(false);
      return;
    }
    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (cancelled) return;
        setStatus(data.session ? "master" : "locked");
        if (data.session) {
          // Signed-in accounts license this device in the background, so the
          // pad keeps working offline even after the session expires.
          const issued = await licenseDeviceForAccount(deviceHex()).catch(() => null);
          if (!cancelled && issued?.ok) {
            rememberLicense(issued.info);
            setLicense(issued.info);
          }
          await syncProfileWithServer().catch(() => undefined);
        }
      })
      .catch(() => {
        if (!cancelled) setStatus("locked");
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const activate = useCallback(
    async (key: string) => {
      const result = verifyLicense(LICENSE_PUBLIC_KEY, deviceHex(), key);
      if (!result.ok) return { ok: false as const, error: result.error };
      try {
        localStorage.setItem("rx2.license", JSON.stringify(result.info));
      } catch {
        /* storage unavailable: keep working this session */
      }
      setLicense(result.info);
      setStatus("licensed");
      return { ok: true as const };
    },
    [],
  );

  const signIn = useCallback(async (username: string, password: string) => {
    if (!supabase)
      return {
        ok: false as const,
        error: "masterNotConfigured" as const,
      };
    const u = username.trim().toLowerCase();
    const { error } = await supabase.auth.signInWithPassword({
      email: u.includes("@") ? u : `${u}@rx.local`,
      password,
    });
    if (error) return { ok: false as const, error: error.message };
    setStatus("master");
    // Licensing right here is the whole point: one sign-in unlocks the pad and
    // leaves a key on the device, so nothing has to be copied by hand.
    const issued = await licenseDeviceForAccount(deviceHex()).catch(() => null);
    if (issued?.ok) {
      rememberLicense(issued.info);
      setLicense(issued.info);
    }
    await syncProfileWithServer().catch(() => undefined);
    return { ok: true as const };
  }, []);

  const lock = useCallback(() => {
    try {
      localStorage.removeItem("rx2.license");
      localStorage.removeItem("rx2.master-session");
    } catch {
      /* ignore */
    }
    supabase?.auth.signOut();
    setLicense(null);
    setStatus("locked");
  }, []);

  const value = useMemo(
    () => ({
      status,
      license,
      deviceLabel,
      activate,
      signIn,
      lock,
      checking: checking || status === "checking",
    }),
    [status, license, deviceLabel, activate, signIn, lock, checking],
  );

  return <AccessContext.Provider value={value}>{children}</AccessContext.Provider>;
}

export function useAccess(): AccessValue {
  const value = useContext(AccessContext);
  if (!value) throw new Error("useAccess outside provider");
  return value;
}

export { masterLoginConfigured };
