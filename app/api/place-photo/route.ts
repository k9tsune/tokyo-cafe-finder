// Live Google Places photo for ONE cafe page view.
//
//   GET /api/place-photo?slug=<cafe-slug>&w=<width>              -> 302 to the photo
//   GET /api/place-photo?slug=<cafe-slug>&w=<width>&format=json  -> { photoUri, author, mapsUri }
//
// The cafe page uses the JSON form so it can show the photographer's credit for
// exactly the photo it displays (Google requires that credit). Each successful
// call costs one billed Place Photos request, so:
//
//  - OFF by default: nothing reaches Google unless PLACES_PHOTOS_ENABLE=1 and
//    GOOGLE_PLACES_KEY are set (lib/places.ts).
//  - The client sends a cafe slug, never a Google reference. The server maps it
//    to the stored place ID, so callers can't make us fetch arbitrary places.
//  - Same-origin only (Sec-Fetch-Site, else a matching Referer; neither = refused),
//    and honest bots get the free image instead of spending quota.
//  - Nothing from Google is cached: photo names and URLs are fetched fresh and
//    answered with `private, no-store`.
//  - If Google says no (daily quota used up, billing off, any error), the answer
//    is the cafe's free category image with a short cache, so the page never
//    shows a broken image. After a quota answer this server instance stops
//    asking Google until the quota resets.
//  - The real spending limit is the per-day quota in Google Cloud. See the
//    setup guide linked from SECURITY.md.

import { getVenue } from "@/lib/db";
import { placeIdFor, placesPhotosEnabled, mapsUrlFor } from "@/lib/places";
import { fetchPlacePhoto } from "@/lib/place-photo";
import { categoryImageFor, categoryImageSrc } from "@/lib/cafe-image";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WIDTHS = [400, 800, 1000, 1200];
const NO_STORE = { "Cache-Control": "private, no-store" };
const CACHE_OFF = "public, max-age=3600, s-maxage=3600"; // switch off / no place ID: stable until the next deploy
const CACHE_SHORT = "public, max-age=300, s-maxage=600"; // Google said no: retry in a few minutes
const BOT_UA =
  /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|headless|lighthouse|curl|wget|python|httpclient|go-http|java\//i;

// Per-instance pause after Google reports a quota or permission problem, so a
// used-up day doesn't keep calling Google (or keep re-failing) on every view.
let pausedUntil = 0;

function sameOrigin(req: Request): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  const referer = req.headers.get("referer");
  if (!referer) return false;
  try {
    const host = req.headers.get("host") || new URL(req.url).host;
    return new URL(referer).host === host;
  } catch {
    return false;
  }
}

function fallback(req: Request, slug: string, w: number, json: boolean, cacheControl: string): Response {
  if (json) return Response.json({ fallback: true }, { headers: { "Cache-Control": cacheControl } });
  const v = getVenue(slug);
  const cat = v ? categoryImageFor(v.name, v.nameJa, v.slug) : null;
  if (!cat) return new Response("No image", { status: 404, headers: NO_STORE });
  const location = new URL(categoryImageSrc(cat, w), req.url).toString();
  return new Response(null, { status: 302, headers: { Location: location, "Cache-Control": cacheControl } });
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const slug = url.searchParams.get("slug") || "";
  const json = url.searchParams.get("format") === "json";
  const reqW = parseInt(url.searchParams.get("w") || "1000", 10) || 1000;
  // Snap to a few widths so the endpoint can't be swept into many distinct calls.
  const w = WIDTHS.reduce((best, a) => (Math.abs(a - reqW) < Math.abs(best - reqW) ? a : best), 1000);

  if (!/^[a-z0-9_-]{1,100}$/.test(slug) || !getVenue(slug)) {
    return new Response("Not found", { status: 404, headers: NO_STORE });
  }
  if (!sameOrigin(req)) return new Response("Forbidden", { status: 403, headers: NO_STORE });

  if (!placesPhotosEnabled()) return fallback(req, slug, w, json, CACHE_OFF);
  const placeId = placeIdFor(slug);
  if (!placeId) return fallback(req, slug, w, json, CACHE_OFF);
  // Not cached at the CDN, so a bot's visit can't make real visitors miss a photo.
  if (BOT_UA.test(req.headers.get("user-agent") || "")) return fallback(req, slug, w, json, "private, no-store");
  if (Date.now() < pausedUntil) return fallback(req, slug, w, json, CACHE_SHORT);

  let result;
  try {
    result = await fetchPlacePhoto(placeId, w, process.env.GOOGLE_PLACES_KEY as string);
  } catch {
    result = { ok: false as const, reason: "error" as const, pauseMs: 0 };
  }
  if (!result.ok) {
    if (result.pauseMs > 0) pausedUntil = Date.now() + result.pauseMs;
    return fallback(req, slug, w, json, CACHE_SHORT);
  }

  const mapsUri = mapsUrlFor(getVenue(slug)?.name || slug, placeId);
  if (json) {
    return Response.json({ photoUri: result.photoUri, author: result.author, mapsUri }, { headers: NO_STORE });
  }
  return new Response(null, { status: 302, headers: { Location: result.photoUri, ...NO_STORE } });
}
