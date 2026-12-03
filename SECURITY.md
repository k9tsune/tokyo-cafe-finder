# Security & cost-safety notes — WorkingCafes

A running record of the site's security/cost safeguards and the follow-ups still
owed. Reviewed during the pre-growth audit (Aug 2026).

## In place (do not remove without a replacement)

**Google Places cost controls** (the API that caused the Aug 2026 overspend)
- Two switches, both **off by default**: `PLACES_ENABLE=1` (the place-ID lookup
  script) and `PLACES_PHOTOS_ENABLE=1` (live photos on cafe pages; also needs
  `GOOGLE_PLACES_KEY`). Neither runs during `npm run build`.
- **Status (2026-12-04): both are on in production, within the free tier.**
  - `PLACES_PHOTOS_ENABLE=1` is set in Vercel (Production only).
  - The repo variable `PLACES_ENABLE=1` lets the daily `places.yml` workflow (13:17 JST) add up to 25 place IDs a day.
- The lookup (`scripts/fetch-places.mjs`, run by `.github/workflows/places.yml`)
  uses the IDs-only field mask `places.id` (free), stores **only place IDs** in
  `data/places.json`, is capped at `PLACES_MAX_NEW` (default 25) per run, skips
  chains and cafes with a free photo, and stops at the first 429/403.
- **Per-day quotas in Google Cloud are the hard spending limit**: photo requests
  about 30/day, and every other Places API (New) method 30/day or 0. Budgets
  only send alerts.

**Photo route** `app/api/place-photo/route.ts`
- Takes a cafe **slug**, never a Google reference. The server maps it to the
  stored place ID, so callers can't make it fetch arbitrary places.
- Same-origin only: `Sec-Fetch-Site: same-origin`, else a matching `Referer`;
  neither means 403. Honest bots get the free image without a Google call.
- Nothing from Google is cached: fetches use `cache: "no-store"` and answers
  are `private, no-store` (Google's terms forbid caching photo names).
- Any Google error (429 quota, 403, timeout) falls back to the free category
  image with a short cache, and the instance pauses Google calls until the
  daily quota resets. The page never shows a broken image.
- Width snapped to a small allow-list; 6s upstream timeout.

**Secrets**
- No secrets committed. `GOOGLE_PLACES_KEY`, `HOTPEPPER_KEY`, `ANTHROPIC_API_KEY`
  are env vars / GitHub secrets. Only the Cloudflare **beacon token** is in code,
  which is public by design.
- The GitHub push token used for automation is repo-scoped; rotate on expiry.

**GitHub Actions**
- `claude.yml` (the `@claude` builder) only runs for repo
  owner/member/collaborator authors — not any public user.
- `hotpepper.yml` is incremental, free/unmetered, and can't self-loop.

**App hardening**
- Security headers in `next.config.js`: `X-Frame-Options`, `X-Content-Type-Options`,
  `Referrer-Policy`, `Strict-Transport-Security`; `X-Powered-By` removed.
- JSON-LD output (`lib/schema-org.tsx`) is escaped — auto-published cafe prose is
  treated as untrusted.
- Maps use free services with no metered cost: Google Maps Embed API (single-cafe map, free and unlimited) and OpenFreeMap vector tiles (pin maps, no key, no view limit; standard OSM tiles as a backup if it can't load). Do not switch the pin maps to the Maps JavaScript API — it is billed per map load.

## Open follow-ups (Google Places has been live since 2026-12-04)

The monthly security check reminds the owner of every item still listed here.
Remove an item once it is done.

1. **(Optional) Rate-limit `/api/place-photo`.** The per-day quota already makes
   overspending impossible; a Vercel or Cloudflare WAF rate limit would only stop
   one visitor from using up a whole day's photos.
2. **Restrict the Maps Embed key.** In Google Cloud → Credentials, confirm
   `NEXT_PUBLIC_GMAPS_EMBED_KEY` is restricted to the **Maps Embed API** and to
   the site's domains (`workingcafes.com`, `*.vercel.app`). It's a public
   (client-side) key, so restriction is its only protection.

## Scale follow-ups (not urgent)
- `lib/db.ts` now uses O(1) index maps; keep new lookups off full scans.
- `ExploreMap` renders only nearby pins on context pages; if expanding beyond
  Tokyo, stop shipping the global point set on every page (scope it per route).
