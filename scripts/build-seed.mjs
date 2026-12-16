// Transforms the web-researched raw cafe data (data/collected/raw/*.json) into
// the app's seed dataset: data/seed/{venues,areas,stations}.json.
//
// Notes:
// - Coordinates come from an approximate STATION lookup (station-level), used
//   only for "near me" distance sorting and JSON-LD geo. The on-page map uses a
//   precise text query (name + address), so exact cafe coordinates aren't needed
//   for the map or directions. A later geocoding pass can refine per-cafe coords.
// - lastChecked is stamped with the research date. Confidence is carried through
//   from the researchers (high = 2+ agreeing sources).

import { readFile, writeFile, readdir } from "node:fs/promises";
import { readFileSync } from "node:fs";

// Precise station coordinates (generated from an open railway-station dataset,
// see data/station-coords.json), keyed by station slug. Used as a fallback for
// stations not in the hand-curated STATIONS lookup below.
let STATION_COORDS = {};
try {
  STATION_COORDS = JSON.parse(readFileSync(new URL("../data/station-coords.json", import.meta.url), "utf8"));
} catch { /* file optional */ }

// Optional map of exact cafe name -> verified official Instagram URL.
let INSTAGRAM = {};
try {
  INSTAGRAM = JSON.parse(readFileSync(new URL("../data/collected/instagram.json", import.meta.url), "utf8"));
} catch { /* file optional */ }

// Fallback "checked" date, used only for a record that doesn't carry its own
// lastChecked. Per-record lastChecked (written by the weekly researcher onto the
// cafes it actually re-verifies) takes precedence — so the freshness date is
// honest per cafe and the "re-check the oldest lastChecked first" rule has real
// dates to sort on. New records missing the field default to the build date.
const TODAY = new Date().toISOString().slice(0, 10);

// Open 24 hours: explicit flag from data, or clear "24 hours" wording.
function isOpen24h(r) {
  if (r && r.open24h === true) return true;
  return /24\s*h(ou)?rs?|24\s*時間|24\/7/i.test(String((r && r.businessHours) || ""));
}

// Canonical station name: always ends in " Station" so that raw values like
// "Shibuya" and "Shibuya Station" collapse to one station (and read distinctly
// from the ward/area of the same name, e.g. the "Shibuya" area).
function canonStation(name) {
  const n = String(name || "").trim().replace(/\s+station$/i, "");
  return n ? `${n} Station` : "";
}

// Open late: closes at/after ~23:00, or overnight (past midnight / "翌"), or 24h.
function isLateNight(bh) {
  if (!bh) return false;
  const s = String(bh);
  if (isOpen24h({ businessHours: s })) return true;
  if (/翌|midnight|深夜|overnight|late/i.test(s)) return true;
  // Look at the closing time after a dash/tilde, e.g. "11:00-23:00" or "17:00-5:00".
  const m = s.match(/[-–—~〜]\s*(翌)?\s*(\d{1,2})(?::\d{2})?/);
  if (m) {
    const h = parseInt(m[2], 10);
    if (!Number.isNaN(h) && (h >= 23 || h <= 6)) return true;
  }
  return false;
}

// Approximate station coordinates + lines + home area (station-level accuracy).
const STATIONS = {
  "Shibuya Station":      { slug: "shibuya-station",      lat: 35.6580, lng: 139.7016, area: "shibuya",  lines: ["JR Yamanote", "Ginza", "Hanzomon", "Fukutoshin", "Tokyu Toyoko"] },
  "Shinjuku Station":     { slug: "shinjuku-station",     lat: 35.6896, lng: 139.7004, area: "shinjuku", lines: ["JR Yamanote", "JR Chuo", "Marunouchi", "Odakyu", "Keio"] },
  "Shinjuku-sanchome":    { slug: "shinjuku-sanchome",    lat: 35.6906, lng: 139.7053, area: "shinjuku", lines: ["Marunouchi", "Fukutoshin", "Toei Shinjuku"] },
  "Shinjuku-gyoenmae":    { slug: "shinjuku-gyoenmae",    lat: 35.6879, lng: 139.7101, area: "shinjuku", lines: ["Marunouchi"] },
  "Nishi-Shinjuku":       { slug: "nishi-shinjuku",       lat: 35.6939, lng: 139.6929, area: "shinjuku", lines: ["Marunouchi"] },
  "Iidabashi":            { slug: "iidabashi",            lat: 35.7020, lng: 139.7449, area: "shinjuku", lines: ["JR Chuo-Sobu", "Tozai", "Yurakucho", "Namboku", "Toei Oedo"] },
  "Roppongi":             { slug: "roppongi",             lat: 35.6628, lng: 139.7315, area: "minato",   lines: ["Hibiya", "Toei Oedo"] },
  "Azabu-Juban":          { slug: "azabu-juban",          lat: 35.6556, lng: 139.7365, area: "minato",   lines: ["Namboku", "Toei Oedo"] },
  "Shimbashi":            { slug: "shimbashi",            lat: 35.6664, lng: 139.7583, area: "minato",   lines: ["JR Yamanote", "Ginza", "Toei Asakusa", "Yurikamome"] },
  "Uchisaiwaicho":        { slug: "uchisaiwaicho",        lat: 35.6690, lng: 139.7530, area: "minato",   lines: ["Toei Mita"] },
  "Tamachi":              { slug: "tamachi",              lat: 35.6457, lng: 139.7476, area: "minato",   lines: ["JR Yamanote", "JR Keihin-Tohoku"] },
  "Omotesando":           { slug: "omotesando",           lat: 35.6652, lng: 139.7126, area: "minato",   lines: ["Ginza", "Chiyoda", "Hanzomon"] },
  "Nakameguro":           { slug: "nakameguro",           lat: 35.6440, lng: 139.6987, area: "meguro",   lines: ["Tokyu Toyoko", "Hibiya"] },
  "Jiyugaoka":            { slug: "jiyugaoka",            lat: 35.6076, lng: 139.6690, area: "meguro",   lines: ["Tokyu Toyoko", "Tokyu Oimachi"] },
  "Meguro":               { slug: "meguro",               lat: 35.6339, lng: 139.7160, area: "meguro",   lines: ["JR Yamanote", "Namboku", "Toei Mita", "Tokyu Meguro"] },
  "Tokyo Station":        { slug: "tokyo-station",        lat: 35.6812, lng: 139.7671, area: "chiyoda",  lines: ["JR Yamanote", "Marunouchi", "Tokaido Shinkansen"] },
  "Yurakucho":            { slug: "yurakucho",            lat: 35.6749, lng: 139.7630, area: "chiyoda",  lines: ["JR Yamanote", "Yurakucho"] },
  "Otemachi":             { slug: "otemachi",             lat: 35.6876, lng: 139.7665, area: "chiyoda",  lines: ["Marunouchi", "Tozai", "Chiyoda", "Hanzomon", "Toei Mita"] },
  "Kanda":                { slug: "kanda",                lat: 35.6918, lng: 139.7709, area: "chiyoda",  lines: ["JR Yamanote", "Ginza"] },
  "Akihabara":            { slug: "akihabara",            lat: 35.6984, lng: 139.7731, area: "chiyoda",  lines: ["JR Yamanote", "JR Sobu", "Hibiya", "Tsukuba Express"] },
  "Jimbocho":             { slug: "jimbocho",             lat: 35.6959, lng: 139.7576, area: "chiyoda",  lines: ["Toei Mita", "Toei Shinjuku", "Hanzomon"] },
  "Tennozu Isle":         { slug: "tennozu-isle",         lat: 35.6222, lng: 139.7503, area: "shinagawa", lines: ["Tokyo Monorail", "Rinkai"] },
  "Shinagawa Seaside":    { slug: "shinagawa-seaside",    lat: 35.6093, lng: 139.7503, area: "shinagawa", lines: ["Rinkai"] },

  // ---- Osaka ----------------------------------------------------------------
  // Station-level approximations, same accuracy as the Tokyo set above.
  "Umeda":                { slug: "umeda",                lat: 34.7025, lng: 135.4959, area: "kita-osaka",  lines: ["JR Osaka", "Midosuji", "Hankyu", "Hanshin"] },
  "Higashi-Umeda":        { slug: "higashi-umeda",        lat: 34.7016, lng: 135.5010, area: "kita-osaka",  lines: ["Tanimachi"] },
  "Nishi-Umeda":          { slug: "nishi-umeda",          lat: 34.6998, lng: 135.4936, area: "kita-osaka",  lines: ["Yotsubashi"] },
  "Minami-morimachi":     { slug: "minami-morimachi",     lat: 34.6964, lng: 135.5106, area: "kita-osaka",  lines: ["Tanimachi", "Sakaisuji"] },
  "Nakazakicho":          { slug: "nakazakicho",          lat: 34.7074, lng: 135.5063, area: "kita-osaka",  lines: ["Tanimachi"] },
  "Temma":                { slug: "temma",                lat: 34.7025, lng: 135.5122, area: "kita-osaka",  lines: ["JR Osaka Loop"] },
  "Shinsaibashi":         { slug: "shinsaibashi",         lat: 34.6738, lng: 135.5008, area: "chuo-osaka",  lines: ["Midosuji", "Nagahori Tsurumi-ryokuchi"] },
  "Yodoyabashi":          { slug: "yodoyabashi",          lat: 34.6927, lng: 135.5013, area: "chuo-osaka",  lines: ["Midosuji", "Keihan"] },
  "Honmachi":             { slug: "honmachi",             lat: 34.6829, lng: 135.4998, area: "chuo-osaka",  lines: ["Midosuji", "Chuo", "Yotsubashi"] },
  "Sakaisuji-Honmachi":   { slug: "sakaisuji-honmachi",   lat: 34.6829, lng: 135.5066, area: "chuo-osaka",  lines: ["Sakaisuji", "Chuo"] },
  "Kitahama":             { slug: "kitahama",             lat: 34.6918, lng: 135.5065, area: "chuo-osaka",  lines: ["Sakaisuji", "Keihan"] },
  "Tenmabashi":           { slug: "tenmabashi",           lat: 34.6878, lng: 135.5157, area: "chuo-osaka",  lines: ["Tanimachi", "Keihan"] },
  "Tanimachi 4-chome":    { slug: "tanimachi-4-chome",    lat: 34.6826, lng: 135.5147, area: "chuo-osaka",  lines: ["Tanimachi", "Chuo"] },
  "Tanimachi 9-chome":    { slug: "tanimachi-9-chome",    lat: 34.6657, lng: 135.5168, area: "chuo-osaka",  lines: ["Tanimachi", "Sennichimae", "Kintetsu"] },
  "Tamatsukuri":          { slug: "tamatsukuri",          lat: 34.6766, lng: 135.5302, area: "chuo-osaka",  lines: ["JR Osaka Loop", "Nagahori Tsurumi-ryokuchi"] },
  "Namba":                { slug: "namba",                lat: 34.6657, lng: 135.5016, area: "naniwa",      lines: ["Midosuji", "Yotsubashi", "Sennichimae", "Nankai", "Kintetsu"] },
  "Nipponbashi":          { slug: "nipponbashi",          lat: 34.6650, lng: 135.5064, area: "naniwa",      lines: ["Sennichimae", "Sakaisuji", "Kintetsu"] },
  "Ebisucho":             { slug: "ebisucho",             lat: 34.6520, lng: 135.5057, area: "naniwa",      lines: ["Sakaisuji"] },
  "Daikokucho":           { slug: "daikokucho",           lat: 34.6539, lng: 135.4965, area: "naniwa",      lines: ["Midosuji", "Yotsubashi"] },
  "Imamiya-Ebisu":        { slug: "imamiya-ebisu",        lat: 34.6568, lng: 135.5003, area: "naniwa",      lines: ["Nankai"] },
  "Sakuragawa":           { slug: "sakuragawa",           lat: 34.6676, lng: 135.4927, area: "naniwa",      lines: ["Sennichimae", "Hanshin Namba"] },
  "Yotsubashi":           { slug: "yotsubashi",           lat: 34.6739, lng: 135.4975, area: "nishi",       lines: ["Yotsubashi"] },
  "Nishi-Ohashi":         { slug: "nishi-ohashi",         lat: 34.6723, lng: 135.4947, area: "nishi",       lines: ["Nagahori Tsurumi-ryokuchi"] },
  "Nishi-Nagahori":       { slug: "nishi-nagahori",       lat: 34.6766, lng: 135.4929, area: "nishi",       lines: ["Sennichimae", "Nagahori Tsurumi-ryokuchi"] },
  "Tennoji":              { slug: "tennoji",              lat: 34.6464, lng: 135.5135, area: "tennoji",     lines: ["JR Osaka Loop", "Midosuji", "Tanimachi"] },
  "Osaka-Abenobashi":     { slug: "osaka-abenobashi",     lat: 34.6457, lng: 135.5136, area: "abeno",       lines: ["Kintetsu Minami-Osaka"] },
  "Uehommachi":           { slug: "uehommachi",           lat: 34.6671, lng: 135.5191, area: "tennoji",     lines: ["Kintetsu Osaka", "Sennichimae"] },
  "Shin-Osaka":           { slug: "shin-osaka",           lat: 34.7338, lng: 135.5003, area: "yodogawa",    lines: ["Tokaido Shinkansen", "JR Kyoto", "Midosuji"] },
  "Nishinakajima-Minamigata": { slug: "nishinakajima-minamigata", lat: 34.7259, lng: 135.4983, area: "yodogawa", lines: ["Midosuji", "Hankyu Kyoto"] },
  "Juso":                 { slug: "juso",                 lat: 34.7213, lng: 135.4834, area: "yodogawa",    lines: ["Hankyu Kobe", "Hankyu Takarazuka", "Hankyu Kyoto"] },
  // Tokyo also has a Kyobashi Station, and Fukushima is a city in Tohoku, so
  // these two carry "(Osaka)" in the name and in the URL.
  "Fukushima (Osaka)":    { slug: "fukushima-osaka",      lat: 34.6972, lng: 135.4867, area: "fukushima",   lines: ["JR Osaka Loop", "Hanshin"] },
  "Shin-Fukushima":       { slug: "shin-fukushima",       lat: 34.6956, lng: 135.4867, area: "fukushima",   lines: ["JR Tozai"] },
  "Noda-Hanshin":         { slug: "noda-hanshin",         lat: 34.6942, lng: 135.4755, area: "fukushima",   lines: ["Sennichimae", "Hanshin"] },
  "Kyobashi (Osaka)":     { slug: "kyobashi-osaka",       lat: 34.6966, lng: 135.5343, area: "miyakojima",  lines: ["JR Osaka Loop", "JR Tozai", "Keihan", "Nagahori Tsurumi-ryokuchi"] },
  "Osaka Business Park":  { slug: "osaka-business-park",  lat: 34.6911, lng: 135.5300, area: "chuo-osaka",  lines: ["Nagahori Tsurumi-ryokuchi"] },
};

// Look up station metadata by canonical name, so both "Shibuya" and
// "Shibuya Station" in the raw data resolve to the same station entry.
const STATIONS_BY_CANON = {};
for (const [k, v] of Object.entries(STATIONS)) {
  STATIONS_BY_CANON[canonStation(k).toLowerCase()] = v;
}

const AREAS = {
  shibuya: {
    name: "Shibuya", lat: 35.6595, lng: 139.7005,
    intro: "Shibuya is one of the best places in Tokyo to work from a cafe: dense with coffee shops, open late, and walkable from the station. Wi-Fi is common here, but power outlets are the real variable — many chain branches have none, so the spots below are marked for both. Use the filters to narrow to cafes with Wi-Fi, outlets, or both.",
  },
  shinjuku: {
    name: "Shinjuku", lat: 35.6896, lng: 139.7006,
    intro: "Shinjuku's cafes cluster around the world's busiest station and stay open late — including several 24-hour kissaten and purpose-built work cafes around Shinjuku-sanchome. Outlet availability swings widely between the big chains and the quieter independents, so filter below for the combination you need.",
  },
  minato: {
    name: "Minato", lat: 35.6580, lng: 139.7516,
    intro: "Minato spans Roppongi, Azabu-Juban, Shimbashi and the Aoyama edge — a business-heavy set of neighborhoods with a strong crop of laptop-friendly cafes, from bookshop-cafes to pay-per-hour work spaces. Many have outlets at most seats; filter for Wi-Fi, outlets, or both.",
  },
  meguro: {
    name: "Meguro", lat: 35.6415, lng: 139.6980,
    intro: "Meguro ward — Nakameguro, Meguro and Jiyugaoka — is calmer and more design-led than the big hubs, with specialty roasters and stylish cafes that tend to be genuinely comfortable for a long session. Outlet placement is often at counters; filter below to find Wi-Fi, outlets, or both.",
  },
  chiyoda: {
    name: "Chiyoda", lat: 35.6940, lng: 139.7536,
    intro: "Chiyoda covers Marunouchi, Otemachi, Kanda, Akihabara and Jimbocho — a weekday business core where reliable chain cafes and a few work-focused independents make it easy to find Wi-Fi and outlets near Tokyo Station. Note some spots close on weekends; filter for what you need.",
  },
  chuo: {
    name: "Chuo", lat: 35.6707, lng: 139.7720,
    intro: "Chuo takes in Ginza, Nihonbashi and Kyobashi — a polished business-and-shopping district where department-store cafes and chain branches offer plenty of Wi-Fi, though outlets are the thing to check. Filter for Wi-Fi, outlets, or both.",
  },
  taito: {
    name: "Taito", lat: 35.7128, lng: 139.7800,
    intro: "Taito spans Ueno, Asakusa and the craft-coffee streets of Kuramae — a sightseeing-heavy area with a surprising number of traveller-friendly work cafes. Filter for Wi-Fi, outlets, or both.",
  },
  toshima: {
    name: "Toshima", lat: 35.7326, lng: 139.7150,
    intro: "Toshima centres on the huge Ikebukuro hub plus quieter Sugamo, Otsuka and Mejiro — well stocked with study cafes and chains. Outlet availability varies, so filter for Wi-Fi, outlets, or both.",
  },
  setagaya: {
    name: "Setagaya", lat: 35.6466, lng: 139.6530,
    intro: "Setagaya — Shimokitazawa, Sangenjaya, Futako-Tamagawa and Kyodo — is residential and independent-leaning, with genuinely comfortable neighbourhood cafes for a long session. Filter for Wi-Fi, outlets, or both.",
  },
  shinagawa: {
    name: "Shinagawa", lat: 35.6092, lng: 139.7302,
    intro: "Shinagawa ward covers Osaki, Gotanda, Oimachi and Musashi-Koyama — office towers and station complexes with a solid set of work cafes. Filter for Wi-Fi, outlets, or both.",
  },
  suginami: {
    name: "Suginami", lat: 35.6994, lng: 139.6365,
    intro: "Suginami — Ogikubo, Koenji, Asagaya and Nishi-Ogikubo — is a laid-back west-side set of neighbourhoods with dedicated work cafes and cheap chains. Filter for Wi-Fi, outlets, or both.",
  },
  nakano: {
    name: "Nakano", lat: 35.7074, lng: 139.6638,
    intro: "Nakano is a compact subculture hub around Nakano and Higashi-Nakano stations, with bookstore cafes and reliable chains good for laptop work. Filter for Wi-Fi, outlets, or both.",
  },
  sumida: {
    name: "Sumida", lat: 35.7107, lng: 139.8015,
    intro: "Sumida takes in Kinshicho, Ryogoku and the Skytree area of Oshiage — a mix of station malls, kissaten and a few 24-hour options. Filter for Wi-Fi, outlets, or both.",
  },
  bunkyo: {
    name: "Bunkyo", lat: 35.7181, lng: 139.7527,
    intro: "Bunkyo is a quiet academic ward around Hongo, Korakuen and Nezu, shaped by the University of Tokyo — plenty of Wi-Fi, though campus-area outlets can be scarce. Filter for Wi-Fi, outlets, or both.",
  },
  koto: {
    name: "Koto", lat: 35.6717, lng: 139.8172,
    intro: "Koto spans Toyosu, Kiba, Kameido and the Ariake waterfront — modern mall complexes and office towers with plenty of chain work cafes. Filter for Wi-Fi, outlets, or both.",
  },
  ota: {
    name: "Ota", lat: 35.5614, lng: 139.7160,
    intro: "Ota reaches from Kamata and Omori down to Haneda Airport — a workmanlike southern ward with dependable station cafes and a few independents. Filter for Wi-Fi, outlets, or both.",
  },
  kita: {
    name: "Kita", lat: 35.7528, lng: 139.7336,
    intro: "Kita centres on lively Akabane plus Oji and Tabata — commuter neighbourhoods with reliable station-building chains. Filter for Wi-Fi, outlets, or both.",
  },
  arakawa: {
    name: "Arakawa", lat: 35.7361, lng: 139.7833,
    intro: "Arakawa runs through Nippori, Nishi-Nippori and Machiya — down-to-earth streets with roomy Renoir tea rooms and budget chains good for long stays. Filter for Wi-Fi, outlets, or both.",
  },
  itabashi: {
    name: "Itabashi", lat: 35.7512, lng: 139.7090,
    intro: "Itabashi covers Narimasu, Shimura and Oyama — a residential north-west ward where cafes with outlets are more scattered, so filter carefully for Wi-Fi, outlets, or both.",
  },
  nerima: {
    name: "Nerima", lat: 35.7357, lng: 139.6517,
    intro: "Nerima — Oizumi-gakuen, Shakujii-koen and Hikarigaoka — is a leafy residential ward with dependable Doutor and Komeda branches near each station. Filter for Wi-Fi, outlets, or both.",
  },
  adachi: {
    name: "Adachi", lat: 35.7750, lng: 139.8046,
    intro: "Adachi centres on the surprisingly lively Kita-senju — a growing cafe and student hub — plus Ayase and Nishiarai. Filter for Wi-Fi, outlets, or both.",
  },
  katsushika: {
    name: "Katsushika", lat: 35.7434, lng: 139.8472,
    intro: "Katsushika takes in Kameari, Shin-Koiwa and Kanamachi — old-Tokyo neighbourhoods with steady station chains for a work stop. Filter for Wi-Fi, outlets, or both.",
  },
  edogawa: {
    name: "Edogawa", lat: 35.7067, lng: 139.8683,
    intro: "Edogawa spans Nishi-Kasai, Kasai, Koiwa and Hirai — an easygoing eastern ward where mall and station Doutor/Tully's branches are the main work options. Filter for Wi-Fi, outlets, or both.",
  },
  // ---- Osaka ----------------------------------------------------------------
  // Tokyo already uses the slugs "kita" and "chuo", so Osaka's wards of the same
  // name are slugged kita-osaka / chuo-osaka to keep every area slug unique.
  "kita-osaka": {
    name: "Kita", city: "osaka", lat: 34.7055, lng: 135.5020,
    intro: "Kita ward is Umeda — Osaka's main station district, and the densest place in the city to find a cafe with an outlet. Chains stack up inside the station buildings and the Osaka Ekimae basements, while Nakazakicho and Temma just north are quieter and more independent. Outlets are the variable rather than Wi-Fi, so filter below for the combination you need.",
  },
  "chuo-osaka": {
    name: "Chuo", city: "osaka", lat: 34.6800, lng: 135.5080,
    intro: "Chuo ward runs from the Kitahama and Yodoyabashi office blocks down through Honmachi to the Shinsaibashi shopping streets. Weekday business cafes here are reliable for both Wi-Fi and outlets, and several branches publish their facilities per store. Filter for Wi-Fi, outlets, or both.",
  },
  nishi: {
    name: "Nishi", city: "osaka", lat: 34.6760, lng: 135.4900,
    intro: "Nishi ward covers Horie and the streets around Utsubo Park — smaller, more design-led and more independent than the big hubs. Coverage here is thinner than Umeda or Namba, which is honest rather than a gap: fewer cafes in this ward publish their Wi-Fi and outlet details. Filter for Wi-Fi, outlets, or both.",
  },
  naniwa: {
    name: "Naniwa", city: "osaka", lat: 34.6580, lng: 135.4980,
    intro: "Naniwa ward is Namba and Nipponbashi — busy, late-opening and well supplied with 24-hour options, including manga kissa with private booths. Namba Parks and the station arches hold most of the laptop-friendly chains. Filter for Wi-Fi, outlets, or both.",
  },
  tennoji: {
    name: "Tennoji", city: "osaka", lat: 34.6530, lng: 135.5180,
    intro: "Most cafes in Tennoji ward are close to Tennoji Station: in the Mio buildings, in the Abechika underground mall and beside Tennoji Park. Two more are at Uehommachi Station to the north. Abeno Harukas, Hoop and Q's Mall are just across the road in Abeno ward, so look at the Abeno page for the cafes inside them. Filter for Wi-Fi, outlets, or both.",
  },
  abeno: {
    name: "Abeno", city: "osaka", lat: 34.6420, lng: 135.5150,
    intro: "Abeno ward starts right across the road from Tennoji Station. Most cafes here are in or next to three big buildings: Abeno Harukas, Hoop and Q's Mall. Nearly all of them have Wi-Fi, and most have outlets at some seats. If you need a private room or a place to work at night, there are also two manga and internet cafes by the station. Filter for Wi-Fi, outlets, or both.",
  },
  yodogawa: {
    name: "Yodogawa", city: "osaka", lat: 34.7270, lng: 135.4880,
    intro: "Yodogawa ward is Shin-Osaka — the shinkansen hub, where business-traveller cafes cluster inside and around the station buildings — plus local Juso and Nishinakajima-Minamigata. Good odds of an outlet near the platforms. Filter for Wi-Fi, outlets, or both.",
  },
  fukushima: {
    name: "Fukushima", city: "osaka", lat: 34.6945, lng: 135.4800,
    intro: "Fukushima ward is one stop west of Osaka Station on the JR Osaka Loop Line, and you can also walk here from Umeda in about 15 to 20 minutes. The cafes are in two groups: small coffee shops and hotel cafes around Fukushima and Shin-Fukushima stations, and a mix of shopping-centre and local cafes around Noda-Hanshin. About half of them are independent, so check the closing day first. Filter for Wi-Fi, outlets, or both.",
  },
  miyakojima: {
    name: "Miyakojima", city: "osaka", lat: 34.7010, lng: 135.5300,
    intro: "The cafes listed for Miyakojima ward are all around Kyobashi, a busy station where the JR Osaka Loop Line meets the Keihan line to Kyoto. You can choose from big chains in the Keihan Mall and the Coms Garden underground mall, a hotel work cafe, a quiet study lounge, and a cafe that is open 24 hours. Almost every cafe here has both Wi-Fi and outlets. Osaka Business Park is a short walk south, in Chuo ward. Filter for Wi-Fi, outlets, or both.",
  },
};

function slugify(s) {
  return String(s).toLowerCase().normalize("NFKD")
    .replace(/&/g, "and").replace(/[^\w\s-]/g, "").trim()
    .replace(/\s+/g, "-").replace(/-+/g, "-").slice(0, 70);
}

async function main() {
  const dir = "data/collected/raw";
  const files = (await readdir(dir)).filter((f) => f.endsWith(".json"));
  let raw = [];
  for (const f of files) raw.push(...JSON.parse(await readFile(`${dir}/${f}`, "utf8")));

  const usedSlugs = new Set();
  const usedStations = new Map();
  const seenKeys = new Set();
  const venues = [];

  // Register a station (by canonical "X Station" name) and return its slug, so a
  // cafe can be attached to more than one nearby station.
  function ensureStation(canonName, areaFallback) {
    const slug = slugify(canonName);
    if (!slug) return null;
    if (!usedStations.has(slug)) {
      const s = STATIONS_BY_CANON[canonName.toLowerCase()];
      // Prefer the precise dataset coordinates; fall back to the curated lookup.
      const coords = STATION_COORDS[slug] || (s ? { lat: s.lat, lng: s.lng } : undefined);
      usedStations.set(slug, {
        slug,
        name: canonName,
        lineNames: s ? s.lines : [],
        areaSlug: s ? s.area : areaFallback,
        ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
      });
    }
    return slug;
  }

  raw.forEach((r, i) => {
    // Canonical station name ("X Station") merges "Shibuya" / "Shibuya Station".
    const stationName = canonStation(r.nearestStation);

    // De-duplicate: same cafe name at the same station = same place, keep first.
    const dupKey = `${slugify(r.name)}|${slugify(stationName)}`;
    if (seenKeys.has(dupKey)) return;
    seenKeys.add(dupKey);

    let slug = slugify(r.name);
    while (usedSlugs.has(slug)) slug = `${slug}-2`;
    usedSlugs.add(slug);

    const st = STATIONS_BY_CANON[stationName.toLowerCase()];
    // A cafe shows on its nearest station plus any listed nearby stations.
    const primarySlug = ensureStation(stationName, r.areaSlug);
    const nearbySlugs = (Array.isArray(r.nearbyStations) ? r.nearbyStations : [])
      .map(canonStation)
      .filter(Boolean)
      .map((n) => ensureStation(n, r.areaSlug))
      .filter(Boolean);
    const stationSlugs = [...new Set([primarySlug, ...nearbySlugs].filter(Boolean))];
    // Coordinates for the cafe's primary station (precise dataset, else curated).
    const primaryCoords = STATION_COORDS[primarySlug] || (st ? { lat: st.lat, lng: st.lng } : undefined);

    venues.push({
      id: `w-${String(i + 1).padStart(4, "0")}`,
      slug,
      name: r.name,
      nameJa: r.nameJa || undefined,
      address: r.address || "",
      areaSlug: r.areaSlug,
      stationSlugs,
      ...(primaryCoords ? { lat: primaryCoords.lat, lng: primaryCoords.lng } : {}),
      nearestStation: stationName || r.nearestStation,
      // null = unknown: the page then shows no walk time, and lists it after cafes with a known one.
      walkMinutes: typeof r.walkMinutes === "number" ? r.walkMinutes : null,
      businessHours: r.businessHours || undefined,
      chainName: r.chainName || undefined,
      priceBand: r.priceBand || undefined,
      // true or false only when a source says so; null = not confirmed (shown as "not confirmed").
      hasWifi: typeof r.hasWifi === "boolean" ? r.hasWifi : null,
      wifiType: r.wifiType || (r.hasWifi ? "free" : "none"),
      hasPower: typeof r.hasPower === "boolean" ? r.hasPower : null,
      powerDensity: r.powerDensity || "none",
      laptopFriendly: !!r.laptopFriendly,
      open24h: isOpen24h(r),
      openLate: isOpen24h(r) || isLateNight(r.businessHours),
      description: r.description || "",
      lastChecked: r.lastChecked || TODAY,
      confidence: r.confidence || "low",
      sourceUrl: Array.isArray(r.sources) ? r.sources[0] : undefined,
      instagram: r.instagram || INSTAGRAM[r.name] || undefined,
    });
  });

  const areas = Object.entries(AREAS).map(([slug, a]) => ({
    slug, name: a.name, city: a.city || "tokyo", introText: a.intro, lat: a.lat, lng: a.lng,
  }));
  const stations = [...usedStations.values()];

  await writeFile("data/seed/venues.json", JSON.stringify(venues, null, 2));
  await writeFile("data/seed/areas.json", JSON.stringify(areas, null, 2));
  await writeFile("data/seed/stations.json", JSON.stringify(stations, null, 2));

  // Summary
  const perArea = {};
  for (const v of venues) perArea[v.areaSlug] = (perArea[v.areaSlug] || 0) + 1;
  const both = venues.filter((v) => v.hasWifi && v.hasPower).length;
  console.log(`Venues: ${venues.length}`);
  console.log(`Per area:`, perArea);
  console.log(`Stations: ${stations.length}`);
  console.log(`With Wi-Fi: ${venues.filter((v) => v.hasWifi).length}, with outlets: ${venues.filter((v) => v.hasPower).length}, with both: ${both}`);
  console.log(`Confidence: high=${venues.filter(v=>v.confidence==="high").length} medium=${venues.filter(v=>v.confidence==="medium").length} low=${venues.filter(v=>v.confidence==="low").length}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
