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
