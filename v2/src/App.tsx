import { useEffect, useState } from "react";
import { useI18n } from "./i18n";
import {
  loadCatalog,
  searchDrugs,
  searchFacilities,
  type Catalog,
  type Drug,
  type Facility,
} from "./data";
import { SearchBox } from "./SearchBox";
import { Workspace } from "./Workspace";
import { Gate } from "./Gate";
import { useAccess } from "./access";

type LoadState =
  | { phase: "loading" }
  | { phase: "error" }
  | { phase: "ready"; catalog: Catalog };

export function App() {
  const { t, lang, setLang } = useI18n();
  const access = useAccess();
  const [state, setState] = useState<LoadState>({ phase: "loading" });

  function load() {
    setState({ phase: "loading" });
    loadCatalog()
      .then((catalog) => setState({ phase: "ready", catalog }))
      .catch(() => setState({ phase: "error" }));
  }

  useEffect(load, []);

  const accessLabel =
    access.status === "master"
      ? t.gateMasterTab
      : `${t.licensedAs} · ${
          access.license?.expiresOn
            ? `${t.expires} ${access.license.expiresOn}`
            : t.never
        }`;

  return (
    <div className="page">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            ℞
          </span>
          <span className="brand-name">{t.appName}</span>
        </div>
        <div className="topbar-end">
          {(access.status === "licensed" || access.status === "master") && (
            <button
              type="button"
              className="access-chip"
              onClick={() => {
                if (window.confirm(t.lockConfirm)) access.lock();
              }}
              title={t.lockConfirm}
            >
              <span
                className="access-dot"
                aria-hidden="true"
                style={
                  access.status === "master" ? { background: "var(--accent-deep)" } : undefined
                }
              />
              {accessLabel}
              <span className="access-lock" aria-hidden="true">
                {t.lock}
              </span>
            </button>
          )}
          <button
            type="button"
            className="lang-toggle"
            aria-label={`${t.langLabel}: ${lang === "en" ? "English" : "বাংলা"}`}
            onClick={() => setLang(lang === "en" ? "bn" : "en")}
          >
            {t.language}
          </button>
        </div>
      </header>

      {access.checking ? (
        <main className="main">
          <div className="load-state" role="status">
            <div className="skeleton skeleton-line" />
            <div className="skeleton skeleton-line short" />
          </div>
        </main>
      ) : access.status === "locked" ? (
        <main className="main">
          <Gate />
        </main>
      ) : (
        <main className="main">
          <section className="hero">
            <p className="eyebrow">{t.eyebrow}</p>
            <h1>{t.headline}</h1>
            <p className="lede">{t.body}</p>
          </section>

          {state.phase === "loading" && (
            <div className="load-state" role="status">
              <div className="skeleton skeleton-line" />
              <div className="skeleton skeleton-line short" />
              <span className="visually-hidden">{t.loading}</span>
              {t.loading}
            </div>
          )}

          {state.phase === "error" && (
            <div className="load-state error" role="alert">
              <p>{t.loadError}</p>
              <button type="button" className="btn-primary" onClick={load}>
                {t.retry}
              </button>
            </div>
          )}

          {state.phase === "ready" && (
            <>
              <Workspace />
            </>
          )}
        </main>
      )}

      <footer className="footer">{t.footer}</footer>
    </div>
  );
}
