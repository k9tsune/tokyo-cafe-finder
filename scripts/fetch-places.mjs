// Finds each independent cafe's Google place ID, and stores nothing else.
//
// Google's terms let us keep the place ID indefinitely and nothing more, so the
// output is data/places.json = { "<cafe-slug>": "<place ID>" | null } (null =
// looked up, no match; delete the entry to retry). Photos are fetched live,
// per page view, by /api/place-photo using that ID.
//
// COST: free. Text Search (New) with the field mask "places.id" is billed as
// "Text Search Essentials (IDs Only)", which has no charge. Adding ANY other
// field (location, photos, displayName…) bills the whole call at a paid SKU,
// so the mask below must stay exactly "places.id".
//
// Safety:
//   - OFF unless PLACES_ENABLE=1 (and GOOGLE_PLACES_KEY) is set.
//   - At most PLACES_MAX_NEW new lookups per run (default 25), which stays under
//     the 30/day Text Search quota the setup guide asks you to set.
//   - Stops at the first quota or permission error, and after 5 failures in a row.
//   - Skips chains (they show their own storefront image), closed cafes, and
//     cafes that already have a free photo (direct or HotPepper).
//   - Never fails the build or the workflow: errors are logged and swallowed.
//
// Run by .github/workflows/places.yml (daily, only when the repo variable
// PLACES_ENABLE is 1), or locally:  PLACES_ENABLE=1 GOOGLE_PLACES_KEY=… npm run places

import { readFile, writeFile } from "node:fs/promises";

const KEY = process.env.GOOGLE_PLACES_KEY;
const FIELD_MASK = "places.id"; // IDs Only = free. Do not add fields.
const PLACE_ID_RE = /^[A-Za-z0-9_-]{10,300}$/;
const CITY_NAMES = { tokyo: "Tokyo", osaka: "Osaka" };

const readJson = async (path, fallback) => {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch {
    return fallback;
  }
};

// Keep only "slug -> place ID or null". Older versions of this script stored
// photo refs and coordinates; those are dropped here and never written again.
function sanitize(cache) {
  const out = {};
  let dropped = 0;
  for (const [slug, value] of Object.entries(cache || {})) {
    if (value === null || (typeof value === "string" && PLACE_ID_RE.test(value))) out[slug] = value;
    else dropped++;
  }
  return { out, dropped };
}

// Sorted keys keep data/places.json diffs small and reviewable.
const sortedJson = (obj) => JSON.stringify(Object.fromEntries(Object.entries(obj).sort(([a], [b]) => a.localeCompare(b))), null, 2) + "\n";

// A box of roughly ±2 km around the cafe's station, so a same-named shop in
// another part of town (or another city) can never be picked.
function boxAround(lat, lng) {
  const dLat = 0.02;
  const dLng = 0.025;
  return { rectangle: { low: { latitude: lat - dLat, longitude: lng - dLng }, high: { latitude: lat + dLat, longitude: lng + dLng } } };
}

async function main() {
  if (process.env.PLACES_ENABLE !== "1") {
    console.log("fetch-places: DISABLED (set PLACES_ENABLE=1 to run). Nothing was sent to Google.");
    return;
  }
  if (!KEY) {
    console.log("fetch-places: no GOOGLE_PLACES_KEY, skipping.");
    return;
  }

  const maxNew = Math.min(100, Math.max(0, parseInt(process.env.PLACES_MAX_NEW || "25", 10) || 0));
  const venues = await readJson("data/seed/venues.json", []);
  const areas = await readJson("data/seed/areas.json", []);
  const hotpepper = await readJson("data/hotpepper.json", {});
  const details = await readJson("data/cafe-details.json", {});
  const matchers = (await readJson("data/chain-matchers.json", { matchers: [] })).matchers.map((m) => new RegExp(m.pattern, "i"));
  const { out: places, dropped } = sanitize(await readJson("data/places.json", {}));
  if (dropped) console.log(`fetch-places: dropped ${dropped} old-format entries (only place IDs are kept).`);

  const cityOfArea = Object.fromEntries(areas.map((a) => [a.slug, a.city]));
  const isChain = (v) => matchers.some((re) => re.test(`${v.name || ""} ${v.nameJa || ""}`));

  const todo = venues.filter(
    (v) =>
      !(v.slug in places) &&
      !details[v.slug]?.closed &&
      !isChain(v) &&
      !v.photoUrl &&
      !hotpepper[v.slug]?.photo
  );

  let found = 0, noMatch = 0, failed = 0, inARow = 0, stopped = "";
  for (const v of todo.slice(0, maxNew)) {
    const cityName = CITY_NAMES[cityOfArea[v.areaSlug]] || "Tokyo";
    const textQuery = [v.nameJa || v.name, v.address || v.nearestStation, `${cityName}, Japan`].filter(Boolean).join(", ");
    const body = { textQuery, pageSize: 1, languageCode: "ja", regionCode: "JP" };
    if (typeof v.lat === "number" && typeof v.lng === "number") body.locationRestriction = boxAround(v.lat, v.lng);
    try {
      const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Goog-Api-Key": KEY, "X-Goog-FieldMask": FIELD_MASK },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
      });
      if (res.status === 429 || res.status === 403) {
        stopped = `Google answered ${res.status} (${res.status === 429 ? "quota used up" : "permission/billing"}), stopping`;
        break;
      }
      if (!res.ok) {
        failed++;
        if (++inARow >= 5) { stopped = "5 failures in a row, stopping"; break; }
        continue;
      }
      inARow = 0;
      const id = (await res.json())?.places?.[0]?.id;
      if (typeof id === "string" && PLACE_ID_RE.test(id)) { places[v.slug] = id; found++; }
      else { places[v.slug] = null; noMatch++; }
    } catch {
      failed++;
      if (++inARow >= 5) { stopped = "5 failures in a row, stopping"; break; }
    }
    await new Promise((r) => setTimeout(r, 150)); // polite pacing
  }

  await writeFile("data/places.json", sortedJson(places));
  const left = Math.max(0, todo.length - found - noMatch);
  console.log(
    `fetch-places: found ${found}, no match ${noMatch}, failed ${failed}; ${left} still to look up` +
      ` (cap ${maxNew} per run)${stopped ? `. ${stopped}.` : "."}`
  );
}

main().catch((e) => {
  console.error("fetch-places (non-fatal):", e.message);
  process.exit(0);
});
