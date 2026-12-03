// City-wide feature pages (e.g. /tokyo/free-wifi-cafes) show the best cafes for
// working, not every match. Listing every match made each page about 2 MB, and
// Vercel counts ISR reads in 8 KB units, so one fetch of one of those pages cost
// as much as about 60 cafe pages. The full lists live on each ward's pages; the
// city-wide page links to them (hubWardLinks).

import type { Venue } from "./types";
import type { CitySlug } from "./cities";
import type { Locale } from "./i18n";
import { getAreasByCity, getVenuesByArea, getVenuesByCity, sortForWork } from "./db";
import { filterByFeature, MIN_FEATURE_VENUES, type FeatureKey } from "./seo";
import { wardNameJa } from "./ward-ja";

/** How many cafes a city-wide feature page shows. */
export const HUB_LIMIT = 60;

/** Every cafe in the city with this feature, best for working first. */
export function cityHubVenues(city: CitySlug, f: FeatureKey): Venue[] {
  return sortForWork(filterByFeature(getVenuesByCity(city), f));
}

export type WardLink = { slug: string; name: string; url: string; count: number };

/**
 * One link per ward that has the feature: to the ward x feature page where it
 * exists (MIN_FEATURE_VENUES or more), otherwise to the ward page. The count is
 * what the visitor will find on that ward's list.
 */
export function hubWardLinks(city: CitySlug, f: FeatureKey, locale: Locale): WardLink[] {
  const prefix = locale === "ja" ? "/ja" : "";
  return getAreasByCity(city)
    .map((a) => {
      const count = filterByFeature(getVenuesByArea(a.slug), f).length;
      const url = count >= MIN_FEATURE_VENUES ? `${prefix}/${city}/${a.slug}/${f}` : `${prefix}/${city}/${a.slug}`;
      return { slug: a.slug, name: locale === "ja" ? wardNameJa(a.slug, a.name) : a.name, url, count };
    })
    .filter((w) => w.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** "A, B, C, and 41 more" (EN) or 「A、B、Cほか41件」 (JA): the first `max` names. */
export function namesSentence(names: string[], locale: Locale, max = 12): string {
  const shown = names.slice(0, max);
  const more = names.length - shown.length;
  if (locale === "ja") return `${shown.join("、")}${more > 0 ? `ほか${more}件` : ""}`;
  return `${shown.join(", ")}${more > 0 ? `, and ${more} more` : ""}`;
}
