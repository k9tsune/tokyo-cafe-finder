// SEO safety check for automated runs (protects Tokyo rankings as the site grows).
//
//   1. On main:      npm run build && node scripts/seo-check.mjs snapshot /tmp/seo-before.json
//   2. On a branch:  npm run build && node scripts/seo-check.mjs snapshot /tmp/seo-after.json
//   3.               node scripts/seo-check.mjs compare /tmp/seo-before.json /tmp/seo-after.json
//
// compare exits 1 (DO NOT MERGE) when:
//   - a URL that existed before is gone — except
//       - a cafe page whose slug is marked { "closed": true } in
//         data/cafe-details.json (closures are expected), or
//       - a page merged into another one: listed with `permanent: true` in
//         redirects() in next.config.js, pointing at a page that still exists, or
//   - an existing page's canonical, hreflang or robots tag changed.
// Title / H1 / description changes are listed for information only: titles carry
// cafe counts ("49 laptop-friendly cafes in Shinjuku"), so they change whenever
// cafes are added, and that is fine.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

// Exact-path permanent redirects from next.config (rules with params or
// wildcards are ignored): Map of source -> destination.
async function permanentRedirects() {
  const dir = process.cwd();
  let cfg = null;
  if (fs.existsSync(path.join(dir, "next.config.js"))) {
    cfg = createRequire(path.join(dir, "package.json"))(path.join(dir, "next.config.js"));
  } else if (fs.existsSync(path.join(dir, "next.config.mjs"))) {
    cfg = (await import(pathToFileURL(path.join(dir, "next.config.mjs")).href)).default;
  }
  const rules = cfg && typeof cfg.redirects === "function" ? await cfg.redirects() : [];
  const map = new Map();
  for (const r of rules) {
    if (r.permanent && !/[:*(]/.test(r.source)) map.set(r.source, r.destination);
  }
  return map;
}

const [cmd, a, b] = process.argv.slice(2);

function snapshot(out) {
  const root = path.join(process.cwd(), ".next/server/app");
  if (!fs.existsSync(root)) throw new Error("No build found — run `npm run build` first.");
  const pick = (t, re) => { const m = t.match(re); return m ? m[1] : null; };
  const text = (s) => (s == null ? null : s.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim());
  const pages = {};
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!e.name.endsWith(".html")) continue;
      let url = "/" + path.relative(root, p).replace(/\.html$/, "").replace(/\\/g, "/");
      if (url === "/index") url = "/";
      if (/\/(_not-found|404|500)$/.test(url)) continue;
      const t = fs.readFileSync(p, "utf8");
      pages[url] = {
        title: text(pick(t, /<title>([\s\S]*?)<\/title>/)),
        h1: text(pick(t, /<h1[^>]*>([\s\S]*?)<\/h1>/)),
        description: pick(t, /<meta name="description" content="([^"]*)"/),
        canonical: pick(t, /<link rel="canonical" href="([^"]+)"/),
        hreflang: [...t.matchAll(/<link rel="alternate" hrefLang="([^"]+)" href="([^"]+)"/g)].map((m) => `${m[1]}=${m[2]}`).sort().join(" "),
        robots: pick(t, /<meta name="robots" content="([^"]+)"/),
      };
    }
  };
  walk(root);
  fs.writeFileSync(out, JSON.stringify(pages));
  console.log(`seo-check: snapshot of ${Object.keys(pages).length} pages -> ${out}`);
}

async function compare(beforeFile, afterFile) {
  const before = JSON.parse(fs.readFileSync(beforeFile, "utf8"));
  const after = JSON.parse(fs.readFileSync(afterFile, "utf8"));
  let closed = {};
  try { closed = JSON.parse(fs.readFileSync("data/cafe-details.json", "utf8")); } catch { /* none */ }
  const isClosedCafe = (url) => {
    const m = url.match(/^\/(?:ja\/)?cafe\/([^/]+)$/);
    return !!(m && closed[m[1]] && closed[m[1]].closed);
  };
  const redirects = await permanentRedirects();

  const fail = [], info = [], removedClosed = [], removedRedirected = [];
  for (const url of Object.keys(before)) {
    if (!after[url]) {
      if (isClosedCafe(url)) removedClosed.push(`REMOVED ${url}`);
      else if (redirects.has(url) && after[redirects.get(url)]) removedRedirected.push(`${url} -> ${redirects.get(url)}`);
      else if (redirects.has(url)) fail.push(`REDIRECT TARGET MISSING ${url} -> ${redirects.get(url)}`);
      else fail.push(`REMOVED ${url}`);
      continue;
    }
    for (const f of ["canonical", "hreflang", "robots"]) {
      if (before[url][f] !== after[url][f]) fail.push(`${f.toUpperCase()} CHANGED ${url}: "${before[url][f]}" -> "${after[url][f]}"`);
    }
    for (const f of ["title", "h1", "description"]) {
      if (before[url][f] !== after[url][f]) info.push(`${f} ${url}: "${before[url][f]}" -> "${after[url][f]}"`);
    }
  }
  const added = Object.keys(after).filter((u) => !before[u]);

  console.log(`seo-check: ${Object.keys(before).length} pages before, ${Object.keys(after).length} after`);
  console.log(`  added: ${added.length}${added.length ? " (e.g. " + added.slice(0, 5).join(", ") + ")" : ""}`);
  console.log(`  removed closed cafes (allowed): ${removedClosed.length}`);
  console.log(`  removed with a permanent redirect (allowed): ${removedRedirected.length}`);
  for (const l of removedRedirected) console.log("   ", l);
  console.log(`  title/H1/description changes (info): ${info.length}`);
  for (const l of info.slice(0, 15)) console.log("   ", l);
  if (fail.length) {
    console.log(`  FAILURES: ${fail.length} — do NOT merge:`);
    for (const l of fail.slice(0, 50)) console.log("   ", l);
    process.exit(1);
  }
  console.log("  OK: no existing URL lost (removed pages are redirected or closed), no canonical/hreflang/robots change.");
}

if (cmd === "snapshot" && a) snapshot(a);
else if (cmd === "compare" && a && b) await compare(a, b);
else {
  console.error("usage: node scripts/seo-check.mjs snapshot <out.json> | compare <before.json> <after.json>");
  process.exit(2);
}
