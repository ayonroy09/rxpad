import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

// The offline app is a single-screen SPA with no client-side router, but the
// preview host (and any static file server without a fallback) gets linked
// paths like /new. Write <route>/index.html so each path serves as HTML
// (extensionless copies download instead of rendering).
const routes = ["new", "admin", "settings", "auth", "licenses", "credentials"];
mkdirSync("dist-offline", { recursive: true });
for (const route of routes) {
  mkdirSync(`dist-offline/${route}`, { recursive: true });
  const html = readFileSync("dist-offline/index.html", "utf8");
  // Absolute base so ./assets/... resolves from the root on nested paths.
  writeFileSync(`dist-offline/${route}/index.html`, html.replace("<head>", '<head>\n    <base href="/">'));
}
console.log("dist-offline: SPA fallback routes written for", routes.join(", "));
