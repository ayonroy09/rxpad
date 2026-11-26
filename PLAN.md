# Rx Pad 2.0 — full rewrite plan

## Goal and users
Rewrite the Loveable-era app as **Rx Pad 2.0**, an offline-first prescription workspace for one doctor in Bangladesh. "Working" means: he can open it, search any of the 18,240 DGDA drugs and 3,004 hospitals/clinics by autocomplete (English or Bangla), write and save prescriptions, print/PDF them, and get it all as an Android app — with a UI rebuilt on the *Clinical Ledger* design direction (calm, dense, green-on-paper).

## Scope
**In scope:** complete UI redesign on design tokens; full Bangla + English localization of every string; autocomplete everywhere (drugs, clinics/hospitals, doctor profile, watermark, patients); public keyless Google connection (published Google Sheet → CSV) so data updates need no hosting and no API key; offline storage; Android shell.
**Out of scope for now:** Supabase/cloud accounts, multi-doctor SaaS, commercial licensing features (kept working but not redesigned yet).

## Architecture
- **Stack:** React 19 + TypeScript + Vite (repo-standard), plain CSS design-token system (no tailwind dependency for the new shell), no backend required.
- **New app lives in `v2/`** with its own vite config; the old `src/` + `offline/` keep working until v2 replaces them.
- **Data:** real bundled data — `offline/public/medicines.json` (18,240 DGDA rows) and the 3,004-row clinic directory (Bangla names included) — loaded and indexed in memory for as-you-type search.
- **Localization:** one `strings` module (en/bn), `<I18nProvider>` + language toggle, persisted in localStorage; Noto Sans Bengali already a dependency.
- **Google connection (keyless, no hosting):** a "Data updates" setting that fetches a **published-to-web Google Sheet CSV** (any public sheet URL) for doctor profile/clinic lists; the user edits data in Google Sheets on his phone, the app ingests it. Optional Google Fonts already self-hosted.
- **Storage:** IndexedDB via Dexie (patients, visits, prescriptions, doctor profile), export/import backup carried over.
- **Android:** existing Capacitor shell repointed at the v2 build in the final phase.

## Risks and assumptions
- Assumed: personal use, data may stay bundled in the repo (user confirmed earlier).
- Assumed: "public API from Google" = Google Sheets published CSV (no key, no hosting) + Google Drawings/uploaded image for the watermark, both fetched at runtime.
- 18k-row JSON in the bundle is acceptable offline (already the case today).

## Phases

## Phase 1: The new workspace shell (this run)
One polished, localized dashboard: drug autocomplete and clinic/hospital autocomplete over the real data, language toggle, Clinical Ledger tokens.
- [ ] `v2/` app scaffold with design-token CSS (paper green palette, type scale, radii, shadows)
- [ ] i18n provider with English + Bangla strings and persisted toggle
- [ ] Drug autocomplete: search brand/generic/manufacturer across 18,240 real DGDA rows
- [ ] Clinic autocomplete: 3,004 real hospitals/clinics, English and Bangla names, address + specialty detail
- [ ] Dashboard composition: stat band, focal search, empty/loading/error states
- [ ] Verified in browser at 390 px and 1280 px, build + tests green

Acceptance: open the preview, toggle বাংলা/English, type in either search box and get instant real results with details.

## Phase 2: Prescription pad rewrite
- [ ] Rebuild the prescription pad on the new tokens: drug picker feeds the pad, dose/duration/frequency controls, advice picker
- [ ] Patients + visits with Dexie, patient autocomplete, visit history
- [ ] Doctor profile editor with Bangla transliteration and watermark image (local upload + Google Drawing URL)
- [ ] Acceptance: write a full prescription for a patient, save it, see it in history.

## Phase 3: Print/PDF + Google Sheets data updates
- [ ] A4 print/PDF output of the new pad (reuse html2canvas-pro + jsPDF pipeline)
- [ ] Settings › Data updates: paste a published Google Sheets CSV URL, preview and import rows (keyless)
- [ ] Acceptance: print a prescription to PDF and pull a sheet edit into the app without reinstalling.

## Phase 4: Offline hardening + Android release
- [ ] Full offline audit (no network at all), backup/restore in the new UI
- [ ] Rebuild Android shell against v2, signed APK, new version release on GitHub
- [ ] Acceptance: install the v2 APK on the phone, everything works in airplane mode.
