// Finds places that are listed twice. Run it after `node scripts/build-seed.mjs`:
//
//   node scripts/check-duplicates.mjs
//
// Cafes: the same shop under two spellings, such as "Excelsior Caffe X" and
// "Excelsior Cafe X", or two English names for one Japanese name.
// Stations: two station pages at the same spot (one station under two
// spellings), or a station exit listed as a station ("Shinjuku (West Exit)").
//
// It prints OK, or lists the problems and exits with code 1.
// Pairs that look alike but are really two places (for example two floors of one
// mall, or two stations at one interchange) go in data/not-duplicates.json, so
// they are not reported again.
import { readFileSync } from "node:fs";

const read = (p, fallback) => {
  try { return JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), "utf8")); } catch { return fallback; }
};
const venues = read("data/seed/venues.json", []);
const stations = read("data/seed/stations.json", []);
const details = read("data/cafe-details.json", {});
const notDuplicates = read("data/not-duplicates.json", {});
const pairId = (a, b) => [a, b].sort().join(" ~ ");
const allowedCafes = new Set((notDuplicates.pairs || []).map((p) => pairId(p.a, p.b)));
const allowedStations = new Set((notDuplicates.stationPairs || []).map((p) => pairId(p.a, p.b)));

// Closed cafes are hidden from the site, but they are still compared: a copy of a
// closed cafe that is still shown must be reported (Reboot Cafe Ogikubo, 2026).
const isClosed = (v) => !!(details[v.slug] && details[v.slug].closed);
const live = venues.filter((v) => !isClosed(v));

// ---- Cafes ----
// The name keys ignore spelling details: case, accents, spaces, punctuation, and
// the words cafe / caffe / coffee / shop / store (コーヒー / 珈琲 / カフェ and a final 店).
const enKey = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
  .replace(/caff?e|coffee|kafe|\bshop\b|\bstore\b/g, "").replace(/[^a-z0-9]/g, "");
const jaKey = (s) => String(s || "").normalize("NFKC").toLowerCase()
  .replace(/[\s・･、。「」()（）\-‐－—―·.,'’&＆]/g, "").replace(/コーヒー|珈琲|カフェ|coffee|caff?e/g, "").replace(/店$/, "");
// Street address: the block number and the district, e.g. "3-19-8 uchikanda".
const addrKey = (a) => {
  const s = String(a || "");
  let m = s.match(/(\d+(?:-\d+){1,3})\s*,?\s*([A-Za-z-]+)/);
  if (m) return `${m[1]} ${m[2].toLowerCase()}`;
  m = s.match(/([A-Za-z-]+)\s+(\d+(?:-\d+){1,3})/);
  return m ? `${m[2]} ${m[1].toLowerCase()}` : null;
};
// The first word of the name, e.g. "starbucks", so two different shops in one building don't match.
const brand = (name) => String(name || "").toLowerCase().replace(/[^a-z0-9 &]/g, "").split(" ")[0];

const checks = [
  ["same English name", (v) => enKey(v.name) || null],
  ["same Japanese name", (v) => { const k = jaKey(v.nameJa); return k.length >= 3 ? k : null; }],
  ["same address and brand", (v) => { const k = addrKey(v.address); return k ? `${k}|${brand(v.name)}` : null; }],
];

const pairs = new Map();
for (const [why, keyOf] of checks) {
  const groups = new Map();
  for (const v of venues) {
    const k = keyOf(v);
    if (k) groups.set(k, [...(groups.get(k) || []), v]);
  }
  for (const list of groups.values()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        if (isClosed(list[i]) && isClosed(list[j])) continue; // both hidden: nothing is shown twice
        const id = pairId(list[i].slug, list[j].slug);
        if (allowedCafes.has(id)) continue;
        if (!pairs.has(id)) pairs.set(id, { a: list[i], b: list[j], why: new Set() });
        pairs.get(id).why.add(why);
      }
    }
  }
}

// ---- Stations ----
// Only stations that have a page: at least one of their cafes is shown (see lib/db.ts).
const shownSlugs = new Set(live.flatMap((v) => v.stationSlugs || []));
const shown = stations.filter((s) => shownSlugs.has(s.slug));
const metres = (a, b) => {
  const R = 6371000, rad = (x) => (x * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const stationProblems = [];
for (const s of shown) {
  if (/\b(exit|entrance)\b/i.test(s.name)) stationProblems.push(`${s.slug} | "${s.name}" is a station exit, not a station`);
}
for (let i = 0; i < shown.length; i++) {
  for (let j = i + 1; j < shown.length; j++) {
    const a = shown[i], b = shown[j];
    if (typeof a.lat !== "number" || typeof b.lat !== "number") continue;
    if (allowedStations.has(pairId(a.slug, b.slug))) continue;
    const m = metres(a, b);
    if (m < 60) stationProblems.push(`${a.slug} | ${b.slug} | two station pages ${Math.round(m)} m apart: "${a.name}" and "${b.name}"`);
  }
}

// ---- Report ----
if (!pairs.size && !stationProblems.length) {
  console.log(`OK: no cafe is listed twice (${live.length} cafes checked), and no station has two pages (${shown.length} stations checked).`);
} else {
  if (pairs.size) {
    console.log(`Found ${pairs.size} possible duplicate cafe listing(s):\n`);
    for (const { a, b, why } of pairs.values()) {
      console.log(`- ${[...why].join(", ")}`);
      for (const v of [a, b]) console.log(`    ${v.slug}${isClosed(v) ? " (marked closed)" : ""} | ${v.name} | ${v.nameJa || ""} | ${v.nearestStation} | ${v.address}`);
    }
    console.log("\nSame shop? Combine the two raw records into one and add the removed slug to data/merged-cafes.json (see docs/automation.md).");
    console.log("One copy marked closed? The other copy is still shown. If the cafe has closed, mark that copy closed too; if it is open, combine them and remove the closed mark.");
    console.log("Really two shops (for example two floors of one mall)? Add the pair to data/not-duplicates.json.\n");
  }
  if (stationProblems.length) {
    console.log(`Found ${stationProblems.length} station page problem(s):\n`);
    for (const p of stationProblems) console.log(`- ${p}`);
    console.log("\nSame station? Use its official name in the raw data (\"Shinjuku\", not \"Shinjuku (West Exit)\") and redirect the old station page in next.config.js.");
    console.log("Really two stations (for example two lines at one interchange)? Add the pair to stationPairs in data/not-duplicates.json.");
  }
  process.exit(1);
}
