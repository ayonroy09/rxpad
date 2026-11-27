import { useState } from "react";
import { useI18n } from "./i18n";
import { useAccess } from "./access";
import { requestPasswordReset } from "./reset-request";

type Mode = "key" | "master";

/**
 * One door: sign in with the clinic account, and this device is licensed
 * automatically so the pad keeps working offline. A license key stays
 * available for a phone that was never online.
 */
export function Gate() {
  const { t } = useI18n();
  const { deviceLabel, activate, signIn } = useAccess();
  const [mode, setMode] = useState<Mode>("master");
  const [key, setKey] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showReset, setShowReset] = useState(false);
  const [resetMsg, setResetMsg] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  async function submitKey(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await activate(key.trim());
    if (!result.ok) setError(result.error);
    setBusy(false);
  }

  async function submitMaster(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await signIn(username, password);
    if (!result.ok)
      setError(result.error === "masterNotConfigured" ? t.masterNotConfigured : result.error);
    setBusy(false);
  }

  async function copyDevice() {
    try {
      await navigator.clipboard.writeText(deviceLabel);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard unavailable */
    }
  }

  async function submitReset() {
    if (resetBusy) return;
    if (!username.trim()) {
      setError(t.resetNeedUser);
      return;
    }
    setResetBusy(true);
    setError(null);
    const result = await requestPasswordReset(username, resetMsg);
    setResetBusy(false);
    if (result.ok) {
      setResetDone(true);
    } else {
      setError(result.error === "offline" ? t.resetOffline : result.error);
    }
  }

  return (
    <section className="gate" aria-labelledby="gate-title">
      <p className="eyebrow">{t.gateEyebrow}</p>
      <h1 id="gate-title">{t.gateTitle}</h1>
      <p className="lede">{t.gateBody}</p>

      <div className="gate-card">
        <div className="gate-tabs" role="tablist" aria-label={t.gateTablist}>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "master"}
            className={mode === "master" ? "gate-tab active" : "gate-tab"}
            onClick={() => {
              setMode("master");
              setError(null);
            }}
          >
            {t.gateMasterTab}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "key"}
            className={mode === "key" ? "gate-tab active" : "gate-tab"}
            onClick={() => {
              setMode("key");
              setError(null);
            }}
          >
            {t.gateKeyTab}
          </button>
        </div>

        {mode === "key" && (
          <form onSubmit={submitKey} className="gate-form">
            <p className="gate-master-hint">{t.gateKeyHint}</p>
            <div className="gate-device">
              <span className="gate-device-label">{t.deviceIdLabel}</span>
              <button
                type="button"
                className="gate-device-code"
                onClick={copyDevice}
                title={t.copyDevice}
                aria-label={`${t.deviceIdLabel} ${deviceLabel} — ${t.copyDevice}`}
              >
                {deviceLabel}
                <span className="gate-copy-hint" aria-hidden="true">
                  {copied ? t.copied : t.copy}
                </span>
              </button>
              <p className="gate-device-hint">{t.deviceIdHint}</p>
            </div>
            <label className="field">
              <span>{t.licenseKeyLabel}</span>
              <input
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder="XXXXXX-XXXXXX-XXXXXX-…"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                required
              />
            </label>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="btn-primary" disabled={busy || !key.trim()}>
              {busy ? t.activating : t.activate}
            </button>
          </form>
        )}

        {mode === "master" && (
          <form onSubmit={submitMaster} className="gate-form">
            <label className="field">
              <span>{t.masterUserLabel}</span>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                required
              />
            </label>
            <label className="field">
              <span>{t.masterPassLabel}</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </label>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            {resetDone ? (
              <p className="gate-master-hint">{t.resetSent}</p>
            ) : showReset ? (
              <>
                <textarea
                  value={resetMsg}
                  onChange={(e) => setResetMsg(e.target.value)}
                  rows={2}
                  placeholder={t.resetPlaceholder}
                />
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={resetBusy}
                  onClick={submitReset}
                >
                  {resetBusy ? t.resetSending : t.resetSend}
                </button>
              </>
            ) : (
              <button
                type="button"
                className="gate-link"
                onClick={() => setShowReset(true)}
              >
                {t.forgotPassword}
              </button>
            )}
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy ? t.signingIn : t.signIn}
            </button>
            <p className="gate-master-hint">{t.gateMasterHint}</p>
          </form>
        )}
      </div>
    </section>
  );
}
