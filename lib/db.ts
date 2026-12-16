// Data-access layer. For the scaffold this reads the seed JSON files, so the
// site runs with `npm run dev` and no database. In Phase B, replace the bodies
// of these functions with Supabase/PostGIS queries — the signatures and the
// types (lib/types.ts) stay identical, so pages don't change. See db/schema.sql.

import type { Area, Station, Venue, UtilityFilter } from "./types";
import type { CitySlug } from "./cities";
import { DEFAULT_CITY, getCity } from "./cities";
import { haversineMeters } from "./geo";
import { stationNameJa } from "./station-ja";
import { wardNameJa } from "./ward-ja";
import venuesData from "@/data/seed/venues.json";
import areasData from "@/data/seed/areas.json";
import stationsData from "@/data/seed/stations.json";
import hotpepperData from "@/data/hotpepper.json";
import cafeDetailsData from "@/data/cafe-details.json";

// JSON is inferred with widened primitives (e.g. string instead of our unions),
// so cast through unknown. In Phase B these come from typed DB queries instead.
type HotpepperInfo = { photo?: string | null; url?: string | null };
const hotpepper = hotpepperData as unknown as Record<string, HotpepperInfo | null>;
// Curated overrides (data/cafe-details.json): English description corrections and
// a `closed` flag. Applied at load so every consumer (page body, metadata, JSON-LD,
// counts) stays consistent. `closed` venues are dropped from the dataset entirely
// so they leave every listing/page/count without editing the 500KB+ seed file.
const detailOverrides = cafeDetailsData as Record<string, { descEn?: string; closed?: boolean }>;

// Merge the free HotPepper photo (+ its required link-back) onto each venue.
// Google Places photos are NOT merged here: only place IDs are stored
// (lib/places.ts) and the photo is fetched live on the cafe page.
const venues = (venuesData as unknown as Venue[])
  .filter((v) => !detailOverrides[v.slug]?.closed)
  .map((v) => {
  const h = hotpepper[v.slug];
  const descEn = detailOverrides[v.slug]?.descEn;
  return {
    ...v,
    ...(descEn ? { description: descEn } : {}),
    ...(h?.photo ? { hotpepperPhoto: h.photo } : {}),
    ...(h?.url ? { hotpepperUrl: h.url } : {}),
  };
});
// Areas and stations use curated (Wikimedia) photos or the generated skyline
// tile only. They never use Google Places photos.
const areas = areasData as unknown as Area[];
// A station is shown only while at least one of its cafes is shown. A station
// whose cafes have all closed gets no empty page, search entry or sitemap line.
const shownStationSlugs = new Set(venues.flatMap((v) => v.stationSlugs));
const stations = (stationsData as unknown as Station[]).filter((s) => shownStationSlugs.has(s.slug));

// Built-once indexes so per-page lookups are O(1)/O(k) instead of scanning the
// whole dataset each time — keeps SSG build time linear as coverage grows.
const venueBySlug = new Map(venues.map((v) => [v.slug, v]));
const areaBySlug = new Map(areas.map((a) => [a.slug, a]));
const stationBySlug = new Map(stations.map((s) => [s.slug, s]));
const venuesByAreaSlug = new Map<string, Venue[]>();
const venuesByStationSlug = new Map<string, Venue[]>();
for (const v of venues) {
  (venuesByAreaSlug.get(v.areaSlug) ?? venuesByAreaSlug.set(v.areaSlug, []).get(v.areaSlug)!).push(v);
  for (const st of v.stationSlugs) {
    (venuesByStationSlug.get(st) ?? venuesByStationSlug.set(st, []).get(st)!).push(v);
  }
}

// City membership. A venue's city comes from its area, and a station's from
// its area too, so "city" never has to be duplicated onto every record.
const areasByCity = new Map<CitySlug, Area[]>();
for (const a of areas) {
  (areasByCity.get(a.city) ?? areasByCity.set(a.city, []).get(a.city)!).push(a);
}
const cityOfAreaSlug = new Map<string, CitySlug>(areas.map((a) => [a.slug, a.city]));

/** The city an area belongs to; falls back to the flagship for unknown slugs. */
export function cityOfArea(areaSlug: string): CitySlug {
  return cityOfAreaSlug.get(areaSlug) ?? DEFAULT_CITY;
}

export function cityOfStation(s: Station): CitySlug {
  return cityOfArea(s.areaSlug);
}

export function cityOfVenue(v: Venue): CitySlug {
  return cityOfArea(v.areaSlug);
}

export function getAllAreas(): Area[] {
  return areas;
}

export function getAreasByCity(city: CitySlug): Area[] {
  return areasByCity.get(city) ?? [];
}

export function getStationsByCity(city: CitySlug): Station[] {
  return stations.filter((s) => cityOfArea(s.areaSlug) === city);
}

export function getVenuesByCity(city: CitySlug): Venue[] {
  return venues.filter((v) => cityOfArea(v.areaSlug) === city);
}

/** Cities that actually have areas with data — never link to an empty city. */
export function getPopulatedCities(): CitySlug[] {
  return [...areasByCity.keys()].filter((c) => (areasByCity.get(c) ?? []).some((a) => (venuesByAreaSlug.get(a.slug) ?? []).length > 0));
}

export function getArea(slug: string): Area | undefined {
  return areaBySlug.get(slug);
}

export function getAllStations(): Station[] {
  return stations;
}

export function getStation(slug: string): Station | undefined {
  return stationBySlug.get(slug);
}

export function getAllVenues(): Venue[] {
  return venues;
}

export function getVenue(slug: string): Venue | undefined {
  return venueBySlug.get(slug);
}

// "Best for working" score: both Wi-Fi + outlets rank highest, then outlets,
// then Wi-Fi; laptop-friendly, more outlets and higher-confidence data add to it.
function workScore(v: Venue): number {
  let s = 0;
  if (v.hasWifi && v.hasPower) s += 100;
  else if (v.hasPower) s += 60;
  else if (v.hasWifi) s += 40;
  if (v.laptopFriendly) s += 20;
  s += v.powerDensity === "many" ? 10 : v.powerDensity === "some" ? 6 : v.powerDensity === "counter" ? 3 : 0;
  s += v.confidence === "high" ? 5 : v.confidence === "medium" ? 2 : 0;
  return s;
}

/** Best for working first (workScore), then shorter walk, then name. Returns a new array. */
export function sortForWork(list: Venue[]): Venue[] {
  return list
    .slice()
    .sort(
      (a, b) =>
        workScore(b) - workScore(a) ||
        (a.walkMinutes ?? 99) - (b.walkMinutes ?? 99) ||
        a.name.localeCompare(b.name)
    );
}

export function getVenuesByArea(areaSlug: string): Venue[] {
  // Ward pages have no single "here", so order by how good each cafe is for
  // working, with walk-time as a tiebreak.
  return sortForWork(venuesByAreaSlug.get(areaSlug) ?? []);
}

export function getVenuesByStation(stationSlug: string): Venue[] {
  // Station pages: nearest first (cafe coords are station-level in the web
  // dataset, so walk-minutes is the real proximity signal), then best-for-work.
  return (venuesByStationSlug.get(stationSlug) ?? [])
    .slice()
    .sort(
      (a, b) =>
        (a.walkMinutes ?? 99) - (b.walkMinutes ?? 99) ||
        workScore(b) - workScore(a) ||
        a.name.localeCompare(b.name)
    );
}

/**
 * The AND/OR utility filter (plan §2.2).
 * - only wifi on            -> require wifi
 * - only power on           -> require power
 * - both on + match "all"   -> require wifi AND power
 * - both on + match "any"   -> require wifi OR power
 * - neither on              -> everything
 */
export function applyUtilityFilter(list: Venue[], f: UtilityFilter): Venue[] {
  if (!f.wifi && !f.power) return list;
  return list.filter((v) => {
    if (f.wifi && !f.power) return v.hasWifi;
    if (f.power && !f.wifi) return v.hasPower;
    // both requested
    return f.match === "any"
      ? v.hasWifi || v.hasPower
      : v.hasWifi && v.hasPower;
  });
}

export function nearestVenues(
  lat: number,
  lng: number,
  limit = 20
): (Venue & { distanceMeters: number })[] {
  return venues
    .filter((v) => typeof v.lat === "number" && typeof v.lng === "number")
    .map((v) => ({ ...v, distanceMeters: haversineMeters(lat, lng, v.lat as number, v.lng as number) }))
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, limit);
}

export type Destination = {
  type: "city" | "station" | "area";
  slug: string;
  name: string;
  /** Japanese name for the /ja search; falls back to the English name. */
  nameJa: string;
  /** The place's city, so Tokyo's Chuo and Osaka's Chuo can be told apart. */
  city: CitySlug;
  href: string;
};

// Full lightweight index handed to the client SearchBar for instant autocomplete
// (no API round-trip, no cost). Cities first, then stations — people search by
// station — then areas.
export function getAllDestinations(): Destination[] {
  const ct: Destination[] = getPopulatedCities().map((slug) => {
    const c = getCity(slug)!;
    return { type: "city", slug, name: c.name, nameJa: c.nameJa, city: slug, href: `/${slug}` };
  });
  const st: Destination[] = stations.map((s) => {
    const city = cityOfArea(s.areaSlug);
    return { type: "station", slug: s.slug, name: s.name, nameJa: stationNameJa(s.name), city, href: `/${city}/station/${s.slug}` };
  });
  const ar: Destination[] = areas.map((a) => ({
    type: "area", slug: a.slug, name: a.name, nameJa: wardNameJa(a.slug, a.name), city: a.city, href: `/${a.city}/${a.slug}`,
  }));
  return [...ct, ...st, ...ar];
}

// Simple search over stations + areas for the search bar autocomplete.
export function searchDestinations(q: string): Array<{
  type: "station" | "area";
  slug: string;
  name: string;
  href: string;
}> {
  const query = q.trim().toLowerCase();
  if (!query) return [];
  const results: Array<{ type: "station" | "area"; slug: string; name: string; href: string }> = [];
  for (const s of stations) {
    if (s.name.toLowerCase().includes(query)) {
      results.push({ type: "station", slug: s.slug, name: s.name, href: `/${cityOfArea(s.areaSlug)}/station/${s.slug}` });
    }
  }
  for (const a of areas) {
    if (a.name.toLowerCase().includes(query)) {
      results.push({ type: "area", slug: a.slug, name: a.name, href: `/${a.city}/${a.slug}` });
    }
  }
  return results.slice(0, 8);
}
