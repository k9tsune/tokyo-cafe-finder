// Copies MapLibre's tile worker into public/maplibre/<version>/ so the site
// serves it itself. Runs as part of `npm run build` (Vercel runs that too).
//
// Why: MapLibre 6 finds its worker file through `import.meta.url`. When Next.js
// (webpack) bundles the library it replaces that with the BUILD MACHINE's
// file:// path, MapLibre rejects it, the worker never starts, and every
// vector-tile map renders blank (raster tiles still worked, which is why the
// old CARTO raster map looked fine). components/MapView.tsx calls
// setWorkerUrl() with the URL of these copies. The version in the path keeps
// the page's MapLibre and its worker in lockstep across upgrades.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const pkgJson = require.resolve("maplibre-gl/package.json");
const { version } = JSON.parse(fs.readFileSync(pkgJson, "utf8"));
const dist = path.join(path.dirname(pkgJson), "dist");

const root = path.join(process.cwd(), "public", "maplibre");
fs.rmSync(root, { recursive: true, force: true }); // drop copies of old versions
const out = path.join(root, version);
fs.mkdirSync(out, { recursive: true });
// The worker imports "./maplibre-gl-shared.mjs", so both must sit side by side.
for (const f of ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"]) {
  fs.copyFileSync(path.join(dist, f), path.join(out, f));
}
console.log(`copy-maplibre-worker: MapLibre ${version} worker -> public/maplibre/${version}/`);
