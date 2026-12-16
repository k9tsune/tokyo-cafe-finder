// Cafes that were listed twice (the same shop under two spellings). Each removed
// listing's slug maps to the slug of the listing that was kept.
const mergedCafes = require("./data/merged-cafes.json").redirects;

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Locale-ready: English is the only active locale for v1, but the routing
  // and metadata are structured so /zh-tw and /ko slot in later (see plan §5.1).
  // When you add locales, switch to next-intl or the App Router i18n config here.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Clickjacking: only our own site may frame our pages. (This does NOT
          // affect our own pages embedding the Google Maps iframe.)
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
        ],
      },
    ];
  },
  // Pages that were merged into another page. Permanent (308) redirects keep
  // their links and search traffic. scripts/seo-check.mjs accepts a removed
  // page only when it is listed here.
  async redirects() {
    return [
      // 2026-12-05: one station had two pages because of two spellings.
      { source: "/tokyo/station/kitasenju-station", destination: "/tokyo/station/kita-senju-station", permanent: true },
      { source: "/ja/tokyo/station/kitasenju-station", destination: "/ja/tokyo/station/kita-senju-station", permanent: true },
      { source: "/tokyo/station/fudomae-station", destination: "/tokyo/station/fudo-mae-station", permanent: true },
      { source: "/ja/tokyo/station/fudomae-station", destination: "/ja/tokyo/station/fudo-mae-station", permanent: true },
      // 2026-12-16: Oshiage station also had a second page as "Oshiage (Skytree)".
      { source: "/tokyo/station/oshiage-skytree-station", destination: "/tokyo/station/oshiage-station", permanent: true },
      { source: "/ja/tokyo/station/oshiage-skytree-station", destination: "/ja/tokyo/station/oshiage-station", permanent: true },
      // 2026-12-16: station exits listed as stations, and a misread station name (旗の台 is Hatanodai).
      { source: "/tokyo/station/shinjuku-west-exit-station", destination: "/tokyo/station/shinjuku-station", permanent: true },
      { source: "/ja/tokyo/station/shinjuku-west-exit-station", destination: "/ja/tokyo/station/shinjuku-station", permanent: true },
      { source: "/tokyo/station/ogikubo-south-exit-station", destination: "/tokyo/station/ogikubo-station", permanent: true },
      { source: "/ja/tokyo/station/ogikubo-south-exit-station", destination: "/ja/tokyo/station/ogikubo-station", permanent: true },
      { source: "/tokyo/station/hatagatadai-station", destination: "/tokyo/station/hatanodai-station", permanent: true },
      { source: "/ja/tokyo/station/hatagatadai-station", destination: "/ja/tokyo/station/hatanodai-station", permanent: true },
      // 2026-12-16: cafes listed twice. The removed listing's page goes to the kept one.
      ...Object.entries(mergedCafes).flatMap(([from, to]) => [
        { source: `/cafe/${from}`, destination: `/cafe/${to}`, permanent: true },
        { source: `/ja/cafe/${from}`, destination: `/ja/cafe/${to}`, permanent: true },
      ]),
    ];
  },
};

module.exports = nextConfig;
