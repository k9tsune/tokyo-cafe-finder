// Finds cafes that are listed twice: the same shop under two spellings, such as
// "Excelsior Caffe X" and "Excelsior Cafe X", or two English names for one
// Japanese name. Run it after `node scripts/build-seed.mjs`:
//
//   node scripts/check-duplicates.mjs
//
// It prints OK, or lists the pairs and exits with code 1.
// Pairs that look alike but are really two shops (for example two floors of one
// mall) go in data/not-duplicates.json, so they are not reported again.
import { readFileSync } from "node:fs";

const read = (p, fallback) => {
  try { return JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), "utf8")); } catch { return fallback; }
};
const venues = read("data/seed/venues.json", []);
const details = read("data/cafe-details.json", {});
const allowed = new Set((read("data/not-duplicates.json", { pairs: [] }).pairs || []).map((p) => [p.a, p.b].sort().join(" ~ ")));

// Closed cafes are hidden from the site, so they can't be shown twice.
const live = venues.filter((v) => !(details[v.slug] && details[v.slug].closed));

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
  for (const v of live) {
    const k = keyOf(v);
    if (k) groups.set(k, [...(groups.get(k) || []), v]);
  }
  for (const list of groups.values()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const id = [list[i].slug, list[j].slug].sort().join(" ~ ");
        if (allowed.has(id)) continue;
        if (!pairs.has(id)) pairs.set(id, { a: list[i], b: list[j], why: new Set() });
        pairs.get(id).why.add(why);
      }
    }
  }
}

if (!pairs.size) {
  console.log(`OK: no cafe is listed twice (${live.length} cafes checked).`);
} else {
  console.log(`Found ${pairs.size} possible duplicate listing(s):\n`);
  for (const { a, b, why } of pairs.values()) {
    console.log(`- ${[...why].join(", ")}`);
    for (const v of [a, b]) console.log(`    ${v.slug} | ${v.name} | ${v.nameJa || ""} | ${v.nearestStation} | ${v.address}`);
  }
  console.log("\nSame shop? Combine the two raw records into one and add the removed slug to data/merged-cafes.json (see docs/automation.md).");
  console.log("Really two shops (for example two floors of one mall)? Add the pair to data/not-duplicates.json.");
  process.exit(1);
}
