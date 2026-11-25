import { readFileSync, writeFileSync } from "node:fs";

// Converts data/directory-pack.json into the plain bundle the offline app
// auto-loads at startup (offline/public/directory.json) — no signing needed
// because the data ships inside the app itself.
const src = process.argv[2] ?? "data/directory-pack.json";
const pack = JSON.parse(readFileSync(src, "utf8")) as {
  kind: string;
  version: number;
  rows: unknown[];
};
if (pack.kind !== "directory" || !Array.isArray(pack.rows))
  throw new Error("Not a directory pack.");
writeFileSync(
  "offline/public/directory.json",
  JSON.stringify({ kind: pack.kind, version: pack.version, rows: pack.rows }),
);
console.log(`offline/public/directory.json: ${pack.rows.length} rows (v${pack.version})`);
