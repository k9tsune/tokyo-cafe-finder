# Automation: scheduled runs, rules and the growth playbook

The site is kept current by **scheduled Claude tasks** on the owner's account.
Each run starts a fresh session, so this file and `CLAUDE.md` are its memory.
A run works on a new branch, opens a PR, checks it, and stops there.
**Runs never merge.** Merging publishes to the live site, so the owner merges,
with one click on GitHub.

| Scheduled task | When (Asia/Tokyo) | What it does |
| --- | --- | --- |
| WorkingCafes — monthly cafe check | 2nd of each month, 09:31 | Re-checks the wards with the oldest `lastChecked`, adds new cafes there, marks closures, refreshes JA descriptions / access / menu / Instagram data. Data only. |
| WorkingCafes — growth: new areas & cities | 16th of each month, 13:56 | Adds new wards and cities from the roadmap below (data + the small registries listed in the playbook). |
| WorkingCafes — start Kyoto (one-off) | 5 Jan 2027, 10:00 | Kicks off the Kyoto launch so it is live before cherry-blossom season. |
| WorkingCafes monthly security check | 1st of each month, 09:00 | Reminds the owner of checks only they can do (Google Cloud billing/quotas, Vercel usage). |

## Hard rules for every run

**Nothing may cost money.**
- Use only free services: GitHub (public repo, free Actions), Vercel Hobby, OpenFreeMap, the Google Maps Embed API, and the free Google Places setup that already exists.
- Never enable a paid API, raise a Google quota, add a paid service or tier, or buy anything.
- Google Places: the daily `places.yml` workflow looks up IDs only, for free. Live photos are capped at 30 a day in Google Cloud, which stays under the 1,000 free a month.
- From Google, store only `place_id`.

**Never invent anything.**
- Every cafe needs at least one real source URL.
- Never invent a floor, item, price, opening hour or turn.
- Confidence must be honest: high means 2 or more agreeing sources. Low-confidence items go to the review queue, not to the site.

**Rights**
- Original prose only; never copy source text.
- Images must be free-licensed (CC0, CC BY, CC BY-SA, PD, Pexels, Pixabay or Unsplash), and the author and license must be recorded.
- Never host or embed Tabelog images.
- Instagram: official embeds of a cafe's OWN posts only.
- **HotPepper is not used.** Its terms forbid sign-up by an agent and earning income from its data without Recruit's written OK, and the site plans to monetize.

**Protect Tokyo SEO.** Never change or delete an existing URL. Never change the title or heading *templates* of existing page types. Data-driven count changes in titles are fine.
- One exception: two pages for the same place, such as one station under two spellings (Kita-senju / Kitasenju, merged 2026-12-05; Hatagatadai / Hatanodai, 2026-12-16), or a station exit listed as a station (Shinjuku (West Exit), 2026-12-16). `node scripts/check-duplicates.mjs` finds both.
  - Use the official spelling in the raw data, so the extra page goes away.
  - A station page also goes away when the last of its cafes closes, because a station page exists only while at least one of its cafes is shown. Redirect it to the nearest station page (Ogikubo (South Exit), 2026-12-16).
  - Add a permanent redirect from the old address to the kept page in `redirects()` in `next.config.js`, for both the EN and the `/ja` page.
  - List the merge in the PR's FLAGGED section, so the owner sees it.
- The same goes for one cafe listed twice under two spellings (26 merged 2026-12-16). `node scripts/check-duplicates.mjs` finds them.
  - Combine the two raw records into one. Keep the slug with the official or clearer name, and take the better-sourced facts from both: station, walk time, address, hours, Wi-Fi and outlets.
  - Keep every source. If the records disagree on Wi-Fi or outlets (one says yes, one says no), set it to `null`.
  - Delete the other record, and remove its slug from `data/places.json` and `data/cafe-descriptions-ja.json`.
  - Add `"<removed-slug>": "<kept-slug>"` to `data/merged-cafes.json`. `next.config.js` turns it into permanent redirects for both the EN and the `/ja` page.
  - If the removed record was the only cafe at a station, keep that station page by listing it in the kept record's `nearbyStations` (only when it is within about 15 minutes' walk). Otherwise redirect the station page too.
  - If the pair is really two shops (for example two floors of one mall), add it to `data/not-duplicates.json` instead.
  - List the merge in the PR's FLAGGED section.

**Plain English** for ESL readers (see `CLAUDE.md`).

## Required checks before a PR is ready to merge

1. `npm ci && npm run build` passes.
2. Run the SEO check. It must print `OK`:
   ```sh
   # FIRST, before changing anything (fresh checkout of main):
   npm ci && npm run build && node scripts/seo-check.mjs snapshot /tmp/seo-before.json
   # after your changes, on your branch:
   npm run build && node scripts/seo-check.mjs snapshot /tmp/seo-after.json
   node scripts/seo-check.mjs compare /tmp/seo-before.json /tmp/seo-after.json
   ```
   - It fails if any existing URL disappears or any canonical, hreflang or robots tag changes.
   - The exceptions:
     - a cafe marked `{ "closed": true }` in `data/cafe-details.json`
     - a merged page with a permanent redirect in `next.config.js` (or `data/merged-cafes.json`) to a page that still exists
3. `node scripts/check-duplicates.mjs` prints `OK`, so no cafe or station is listed twice.
4. The Vercel check on the PR's head commit is `success`. That's the preview build.
5. After the owner merges, the Vercel check on `main` should reach `success`. That's the production deploy.

## Growth roadmap (in order; skip what is already live)

1. **Osaka review queue**: `data/collected/review-queue-osaka.json` holds 7 held-back cafes (6 in Naniwa, 1 in Yodogawa). Re-verify them, and publish those that reach high confidence.
2. **More Osaka wards** (tourist value first):
   - Abeno (Abeno Harukas, Tennoji south)
   - Fukushima (west of Umeda, many cafes)
   - Miyakojima and Joto (Kyobashi)
   - Konohana (Universal Studios Japan)
   - Minato (Osaka Bay, Kaiyukan)
   - Ikuno (Tsuruhashi, Koreatown)
   - Nishinari (Shin-Imamiya hotels)
   - Also deepen Naniwa: Namba is under-covered.
3. **Kyoto**: launch by the end of January 2027, before the cherry blossom in late March to early April.
   - Wards: Shimogyo (Kyoto Station, Shijo), Nakagyo (Karasuma, Kawaramachi), Higashiyama (Gion), Sakyo, Kamigyo, Kita.
   - Visitors move by area and bus, so the ward pages matter most. Many small traditional cafes don't allow laptops, so record that honestly.
4. **Then Fukuoka**, then other large Japanese cities.
5. **Cities outside Japan** (Seoul first, then Bangkok): **ask the owner first.** A new country means new languages, maps and rules, so it isn't an automatic step.

Aim per growth run: about 2 new wards, or 30–60 new well-sourced cafes. Quality comes before count. An area or station page goes live only with at least 5 real cafes.

## Playbook: adding a ward or a city

This is the pattern of the Osaka launch (PR #20).

- **Cafe data:** `data/collected/raw/<city>-<ward>.json`, with the same fields as the existing raw files. Held-back items go to `data/collected/review-queue-<city>.json`.
- **Ward:** add an entry to `AREAS` in `scripts/build-seed.mjs`: `name`, `city`, `lat`, `lng`, and an original plain-English `intro`.
  - Slugs must be unique across ALL cities. Osaka's Kita is `kita-osaka` because Tokyo already has `kita`. Never reuse a slug.
- **Stations:** add entries to `STATIONS` in `scripts/build-seed.mjs`: `slug`, `lat`, `lng`, `area`, `lines`. Put precise coordinates in `data/station-coords.json` if needed.
- **Japanese names:** add the ward name and an original JA intro to `lib/ward-ja.ts`, and the station names to `lib/station-ja.ts`.
- **New city only:** add it to `CitySlug` and `CITIES` in `lib/cities.ts`: `slug`, `name`, `nameJa`, `areaWord`, `areaWordJa`, plus the map centre `lat`, `lng`, `zoom`.
  - Everything else picks it up automatically from the registry: the header menu, homepage section, footer, sitemap, map page (`/<city>/map`) and `llms.txt`.
- **Chains:** a new regional chain with 2+ locations gets a matcher and a free-licensed storefront image. See `CLAUDE.md`; if no free image exists, flag the chain in the PR instead.
- Then run `node scripts/build-seed.mjs` and do the checks above.

## What only the owner can do

These can't be done by a scheduled run:
- Merging PRs, because merging publishes to the live site
- Google Cloud billing and quotas
- Vercel usage and settings
- Search Console: resubmitting the sitemap, validating fixes, reading reports
- Anything that needs a password or a key

The monthly security check reminds the owner about these.
