import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

// The offline app is a single-screen SPA with no client-side router, but the
// preview host (and any static file server without a fallback) gets linked
// paths like /new. Write <route>/index.html so each path serves as HTML
// (extensionless copies download instead of rendering).
export const SPA_FALLBACK_ROUTES = [
  "new",
  "admin",
  "settings",
  "auth",
  "licenses",
  "credentials",
  "account",
];

export function writeSpaFallbackRoutes(outDir = "dist-offline") {
  mkdirSync(outDir, { recursive: true });
  const html = readFileSync(`${outDir}/index.html`, "utf8");
  for (const route of SPA_FALLBACK_ROUTES) {
    mkdirSync(`${outDir}/${route}`, { recursive: true });
    // Absolute base so ./assets/... resolves from the root on nested paths.
    writeFileSync(
      `${outDir}/${route}/index.html`,
      html.replace("<head>", '<head>\n    <base href="/">'),
    );
  }
  console.log(`${outDir}: SPA fallback routes written for`, SPA_FALLBACK_ROUTES.join(", "));
}

// Run directly: regenerate the stubs for an existing dist-offline/.
if (import.meta.main) writeSpaFallbackRoutes();
