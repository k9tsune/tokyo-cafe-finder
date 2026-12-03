import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";
import {
  getAllAreas,
  getAllStations,
  getAllVenues,
  cityOfArea,
  getPopulatedCities,
  getVenuesByArea,
  getVenuesByCity,
  getVenuesByStation,
} from "@/lib/db";
import type { Venue } from "@/lib/types";
import { GUIDES } from "@/lib/guides";
import { GUIDES_JA } from "@/lib/guides-ja";
import { FEATURES, MIN_FEATURE_VENUES, filterByFeature } from "@/lib/seo";

// <lastmod> has to be honest — Google only uses it when it matches real changes.
// A page's date is the newest of:
//   (a) when the cafes it shows were last checked (their `lastChecked`), and
//   (b) when its TEMPLATE last changed in a way search cares about (title,
//       canonical URL, main content). (b) is recorded here: bump the matching
//       date whenever you make such a change to that kind of page.
const REVISED = {
  // Every page: canonical host fixed to www, plus data-driven titles and
  // descriptions on area/station pages (#11, #12).
  site: "2026-09-01",
  // City-wide feature pages (free Wi-Fi, outlets, both, open late): top-60
  // list + every ward linked (#22).
  cityFeature: "2026-12-03",
} as const;

function newest(...dates: (string | undefined)[]): string {
  return dates.filter((d): d is string => !!d).sort().pop() ?? REVISED.site;
}
const checked = (vs: Venue[]) => vs.map((v) => v.lastChecked);

type Entry = MetadataRoute.Sitemap[number];
const page = (url: string, lastModified: string, priority: number, changeFrequency: Entry["changeFrequency"] = "monthly"): Entry => ({
  url,
  lastModified,
  changeFrequency,
  priority,
});

// Auto-generated sitemap. Regenerates on each build/ISR pass, so new area,
// station and cafe pages are submitted to Google without manual work.
export default function sitemap(): MetadataRoute.Sitemap {
  const base = SITE.url;
  const all = getAllVenues();
  const allDate = newest(REVISED.site, ...checked(all));

  // Only cities that actually have cafes get listed — a city page with no
  // venues would be a thin page advertising itself.
  const cities = getPopulatedCities();
  const cityFeatures = ["free-wifi-cafes", "cafes-with-power-outlets", "cafes-with-wifi-and-power", "open-late-cafes"] as const;

  const cityPages = (prefix: string, hubPriority: number) =>
    cities.flatMap((c) => {
      const vs = getVenuesByCity(c);
      return [
        page(`${base}${prefix}/${c}`, newest(REVISED.site, ...checked(vs)), hubPriority, "weekly"),
        ...cityFeatures.map((f) => page(`${base}${prefix}/${c}/${f}`, newest(REVISED.cityFeature, ...checked(vs)), 0.7, "weekly")),
      ];
    });

  const areaPages = (prefix: string, priority: number) =>
    getAllAreas().map((a) => page(`${base}${prefix}/${a.city}/${a.slug}`, newest(REVISED.site, ...checked(getVenuesByArea(a.slug))), priority));

  const stationPages = (prefix: string, priority: number) =>
    getAllStations().map((s) =>
      page(`${base}${prefix}/${cityOfArea(s.areaSlug)}/station/${s.slug}`, newest(REVISED.site, ...checked(getVenuesByStation(s.slug))), priority)
    );

  const cafePages = (prefix: string) => all.map((v) => page(`${base}${prefix}/cafe/${v.slug}`, newest(REVISED.site, v.lastChecked), 0.6));

  // Map pages: Tokyo's is the original /map; every other city has /<city>/map.
  const mapPages = (prefix: string, priority: number) =>
    cities.map((c) =>
      page(`${base}${prefix}${c === "tokyo" ? "" : `/${c}`}/map`, newest(REVISED.site, ...checked(getVenuesByCity(c))), priority, "weekly")
    );

  // Ward x feature pages (both locales) — only the combinations that actually
  // generate, so the sitemap never advertises a 404.
  const featureEn: MetadataRoute.Sitemap = [];
  const featureJa: MetadataRoute.Sitemap = [];
  for (const a of getAllAreas()) {
    const vs = getVenuesByArea(a.slug);
    for (const f of FEATURES) {
      const fvs = filterByFeature(vs, f);
      if (fvs.length < MIN_FEATURE_VENUES) continue;
      const d = newest(REVISED.site, ...checked(fvs));
      featureEn.push(page(`${base}/${a.city}/${a.slug}/${f}`, d, 0.7));
      featureJa.push(page(`${base}/ja/${a.city}/${a.slug}/${f}`, d, 0.7));
    }
  }

  const en: MetadataRoute.Sitemap = [
    page(`${base}`, allDate, 1, "weekly"),
    ...cityPages("", 0.7),
    ...mapPages("", 0.6),
    page(`${base}/guides`, newest(REVISED.site, ...GUIDES.map((g) => g.date)), 0.7, "weekly"),
    ...["/about", "/contact", "/privacy"].map((p) => page(`${base}${p}`, REVISED.site, 0.7, "weekly")),
    ...GUIDES.map((g) => page(`${base}/guides/${g.slug}`, newest(REVISED.site, g.date), 0.7)),
    ...areaPages("", 0.8),
    ...stationPages("", 0.8),
    ...cafePages(""),
    ...featureEn,
  ];

  // Japanese (/ja) routes: home, hub, map, static pages, guides, areas, stations, cafes.
  const ja: MetadataRoute.Sitemap = [
    page(`${base}/ja`, allDate, 0.9, "weekly"),
    ...cityPages("/ja", 0.7),
    ...mapPages("/ja", 0.7),
    page(`${base}/ja/guides`, newest(REVISED.site, ...GUIDES_JA.map((g) => g.date)), 0.7, "weekly"),
    ...["/ja/about", "/ja/contact", "/ja/privacy"].map((p) => page(`${base}${p}`, REVISED.site, 0.7, "weekly")),
    ...GUIDES_JA.map((g) => page(`${base}/ja/guides/${g.slug}`, newest(REVISED.site, g.date), 0.7)),
    ...areaPages("/ja", 0.7),
    ...stationPages("/ja", 0.7),
    ...cafePages("/ja"),
    ...featureJa,
  ];

  return [...en, ...ja];
}
