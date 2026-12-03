// The two Google calls behind one cafe photo. Kept free of path aliases and
// JSON imports so it can be tested on its own with a fake `fetch`.
//
//   1. Place Details (New) with field mask "photos" only. `photos` is in the
//      "Place Details Essentials (IDs Only)" SKU: unlimited and free.
//   2. Place Photos (New) media with skipHttpRedirect=true. This one is BILLED
//      (SKU "Places API Place Details Photos": 1,000 free a month, then
//      $7.00 per 1,000), which is why the per-day quota in Google Cloud is the
//      real spending limit.
//
// Both use `cache: "no-store"`: Google's terms forbid caching photo names, and
// Next.js would otherwise keep fetch responses in its data cache.

export type Author = { name: string; uri?: string };

export type PhotoResult =
  | { ok: true; photoUri: string; author: Author | null }
  | { ok: false; reason: "no-photo" | "quota" | "denied" | "error"; pauseMs: number };

const API = "https://places.googleapis.com/v1";
const PHOTO_NAME_RE = /^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/;
const TIMEOUT_MS = 6000;

/** Milliseconds until the next midnight Pacific, when Google's daily quotas reset. */
export function msUntilPacificMidnight(now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const elapsed = (get("hour") % 24) * 3600 + get("minute") * 60 + get("second");
  return Math.max(60, 86400 - elapsed) * 1000;
}

function httpsOrUndefined(u: unknown): string | undefined {
  if (typeof u !== "string") return undefined;
  try {
    return new URL(u).protocol === "https:" ? u : undefined;
  } catch {
    return undefined;
  }
}

/** Only redirect browsers to Google's own image hosts. */
function isGooglePhotoHost(u: string): boolean {
  try {
    const { protocol, hostname } = new URL(u);
    return protocol === "https:" && (hostname.endsWith(".googleusercontent.com") || hostname.endsWith(".ggpht.com"));
  } catch {
    return false;
  }
}

// Turn a failed Google response into a reason plus how long this server
// instance should stop asking. A daily-quota 429 pauses until the quota
// resets; a per-minute 429 pauses a minute; a 403 (billing off, API not
// enabled, key restricted) pauses ten minutes.
async function failure(res: Response): Promise<PhotoResult> {
  if (res.status === 429) {
    const text = await res.text().catch(() => "");
    const daily = /per day/i.test(text);
    return { ok: false, reason: "quota", pauseMs: daily ? msUntilPacificMidnight() : 60_000 };
  }
  if (res.status === 403) return { ok: false, reason: "denied", pauseMs: 10 * 60_000 };
  if (res.status === 404) return { ok: false, reason: "no-photo", pauseMs: 0 };
  return { ok: false, reason: "error", pauseMs: 0 };
}

export async function fetchPlacePhoto(
  placeId: string,
  widthPx: number,
  key: string,
  f: typeof fetch = fetch
): Promise<PhotoResult> {
  // 1) Fresh photo name + author credit. Free (IDs Only SKU). Never add other
  //    fields to this mask: any other field moves the call to a paid SKU.
  const details = await f(`${API}/places/${encodeURIComponent(placeId)}`, {
    headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": "photos" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  if (!details.ok) return failure(details);
  const body = (await details.json().catch(() => null)) as {
    photos?: Array<{ name?: string; authorAttributions?: Array<{ displayName?: string; uri?: string }> }>;
  } | null;
  const photo = body?.photos?.[0];
  if (!photo?.name || !PHOTO_NAME_RE.test(photo.name)) return { ok: false, reason: "no-photo", pauseMs: 0 };

  // 2) The billed call: a short-lived photo URL (JSON, not image bytes).
  const media = await f(
    `${API}/${photo.name}/media?maxWidthPx=${Math.round(widthPx)}&skipHttpRedirect=true`,
    { headers: { "X-Goog-Api-Key": key }, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" }
  );
  if (!media.ok) return failure(media);
  const m = (await media.json().catch(() => null)) as { photoUri?: unknown } | null;
  if (typeof m?.photoUri !== "string" || !isGooglePhotoHost(m.photoUri)) {
    return { ok: false, reason: "error", pauseMs: 0 };
  }

  const a = photo.authorAttributions?.[0];
  const author = a?.displayName ? { name: a.displayName, uri: httpsOrUndefined(a.uri) } : null;
  return { ok: true, photoUri: m.photoUri, author };
}
