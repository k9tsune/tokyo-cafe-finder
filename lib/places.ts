// Google Places (New): what this site keeps, and when it may show a Google photo.
//
// Google's terms let us store ONE thing indefinitely: the place ID. So
// data/places.json is just `{ "<cafe-slug>": "<place ID>" | null }` (null = looked
// up, no match). Photo names, photo URLs and author credits are fetched fresh by
// /api/place-photo on each page view and never stored or cached.
//
// Server-only: imported by pages at build time and by the API route.

import placesData from "@/data/places.json";
import type { Venue } from "./types";

// Place IDs are URL-safe base64-ish strings ("ChIJ…"). Anything else in the file
// (e.g. an old-format object with photo refs or coordinates) is ignored, so no
// other Google field can leak back into the site from a stale cache.
const PLACE_ID_RE = /^[A-Za-z0-9_-]{10,300}$/;

const placeIds = new Map<string, string>();
for (const [slug, value] of Object.entries(placesData as Record<string, unknown>)) {
  if (typeof value === "string" && PLACE_ID_RE.test(value)) placeIds.set(slug, value);
}

/** The cafe's Google place ID, if the lookup job found one. */
export function placeIdFor(slug: string): string | undefined {
  return placeIds.get(slug);
}

/**
 * The photo kill switch. OFF unless PLACES_PHOTOS_ENABLE=1 AND a key is set.
 * Read at build time (pages decide whether to ask for a photo) and again at
 * request time by the API route, so either side alone keeps Google untouched.
 */
export function placesPhotosEnabled(): boolean {
  return process.env.PLACES_PHOTOS_ENABLE === "1" && !!process.env.GOOGLE_PLACES_KEY;
}

/**
 * Whether a cafe page should try a live Google photo for its main cover.
 * Only the cafe page asks (one billed photo per view, never on list pages),
 * and only for cafes with no free photo of their own.
 */
export function showsGooglePhoto(v: Pick<Venue, "slug" | "photoUrl" | "hotpepperPhoto">): boolean {
  return placesPhotosEnabled() && !v.photoUrl && !v.hotpepperPhoto && placeIds.has(v.slug);
}

/** A Google Maps link to the place (documented Maps URLs format; no API call). */
export function mapsUrlFor(name: string, placeId: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}&query_place_id=${encodeURIComponent(placeId)}`;
}
