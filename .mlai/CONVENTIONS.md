# Conventions

## Guards (added after a mistake repeated)
- Before calling UI work done, render it in the browser at 390px and 1280px and check overflow, clipped text, overlap and contrast.
- Report a test, build or fix as passing only after running it in the same task; quote the command and its result, and write "Not verified:" otherwise.
- Before finishing, stop the servers and background commands you started; long-lived work goes in a job or the preview.
- Fix overflow, clipped text, overlap and low contrast that the browser check reports before calling UI work done.

## Contrast checks (2026-11-27)
- The browser tool's low-contrast warnings on this app are false positives: it cannot resolve an oklch CSS-variable background, so it measures light text against a dark fallback. The unlock screen's real ratios are 15–20:1 (`--foreground` 0.18, `--muted-foreground` 0.34, `--primary` 0.45 with `--primary-foreground` 0.99 on `--card` white).
- When it flags text, compute the ratio from `src/styles.css` tokens instead of restyling, and say in the summary that the warning was checked and dismissed.

## Every update touches all four surfaces (2026-11-27)
- A change is finished only when the code, GitHub, Cloudflare, Supabase and the docs all agree. The checklist with exact commands is `CONTRIBUTING.md` › "Ship checklist — after every update"; `docs/HANDOFF.md` §10 points to it.
- Concretely: push to `master`; rebuild the Worker with the five Supabase env vars and deploy; prove the new code is live by fetching the hashed `/assets/` bundle and grepping a string only the new code has; record the printed Version ID in `docs/HANDOFF.md` §2; re-count the Data Centre tables with an admin session and update the dates in HANDOFF/SUPABASE.
- Docs that must move with the code: `README.md` (release, versionCode, SHA-256), `docs/HANDOFF.md` (head commit, Worker version, counts + checked-on date), `docs/APK.md` (release table), `docs/SUPABASE.md` (schema/counts).
- A stale deploy looks identical to a fresh one from workers.dev; only the recorded Version ID or a bundle grep tells them apart. Check before saying "deployed".

## Windows menu and Windows releases (2026-11-28)
- `windows-shell/src-tauri/src/menu.rs` sends one id per menu item over the `rx-menu` event; `offline/menu-actions.ts` is the only table that answers them, and `offline/__tests__/sync.test.ts` fails if an id has no action. A mismatch is invisible until someone clicks: in 3.0.2 the menu sent `new-rx` / `print-rx` while the app answered `new` / `print`, so File › New prescription and Print… only showed "Open a prescription first."
- `windows-build` reads the public Supabase URL and publishable key from `<site>/api/config` at build time and bakes them into the bundle; they are never committed. A `release` run attaches its files to that release, a manual `workflow_dispatch` run publishes `windows-v<version>` itself — so shipping a Windows build needs no `gh release create`.
- Only a Windows runner produces a trustworthy `.exe`; a Linux workspace can build the bundle (`bun tools/build-windows.ts --build`) but not the installer.
