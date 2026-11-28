/**
 * Assembles the Windows shell's frontend: copies the built offline app
 * (`dist-offline/`) into `windows-shell/web/` and injects the native bridge.
 *
 *   bun tools/build-windows.ts          # reuse dist-offline as it is
 *   bun tools/build-windows.ts --build  # rebuild dist-offline first
 *
 * Tauri bundles `windows-shell/web` (see src-tauri/tauri.conf.json → build.frontendDist),
 * so this must run before `tauri build`. The CI workflow does both on windows-latest.
 */
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const dist = join(root, "dist-offline");
const out = join(root, "windows-shell", "web");
const shim = join(root, "windows-shell", "shell", "rx-native.js");

const rebuild = process.argv.includes("--build");

if (rebuild || !existsSync(join(dist, "index.html"))) {
  console.log("• building the offline app (vite.offline.config.ts)");
  // `bun x` rather than `bunx`: bun.exe is a real executable on Windows, where the
  // bunx shim is a .cmd that execFile cannot launch.
  execFileSync("bun", ["x", "vite", "build", "--config", "vite.offline.config.ts"], {
    cwd: root,
    stdio: "inherit",
  });
}

if (!existsSync(join(dist, "index.html"))) {
  throw new Error(`offline build missing: ${dist}/index.html`);
}
if (!existsSync(shim)) {
  throw new Error(`bridge shim missing: ${shim}`);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(dist, out, { recursive: true });
cpSync(shim, join(out, "rx-native.js"));

function htmlFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...htmlFiles(full));
    else if (entry.isFile() && entry.name.endsWith(".html")) found.push(full);
  }
  return found;
}

const tag = '<script src="/rx-native.js"></script>';
let injected = 0;
for (const file of htmlFiles(out)) {
  const html = readFileSync(file, "utf8");
  if (html.includes("rx-native.js")) {
    injected++;
    continue;
  }
  if (!html.includes("</head>")) {
    throw new Error(`cannot inject the bridge: no </head> in ${file}`);
  }
  writeFileSync(file, html.replace("</head>", `    ${tag}\n  </head>`));
  injected++;
}

if (injected === 0) throw new Error("no HTML pages found in the offline build");

const bytes = (path: string): number => {
  if (!statSync(path).isDirectory()) return statSync(path).size;
  let total = 0;
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    const full = join(path, entry.name);
    total += entry.isDirectory() ? bytes(full) : statSync(full).size;
  }
  return total;
};

console.log(
  `• windows-shell/web ready: ${injected} page(s), ${(bytes(out) / 1024 / 1024).toFixed(1)} MB, bridge injected in every page`,
);
console.log(`  next: cd windows-shell && tauri build --bundles nsis   (Windows)`);
