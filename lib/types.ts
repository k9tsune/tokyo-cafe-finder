import type { CitySlug } from "./cities";

// Core domain types. These mirror db/schema.sql so moving from seed JSON to
// Postgres/PostGIS later is a swap of the data source, not a rewrite.

export type WifiType = "free" | "paid" | "none";
export type PowerDensity = "many" | "some" | "counter" | "none";
export type Confidence = "high" | "medium" | "low";

export interface Venue {
  id: string;
  slug: string;
  name: string;
  nameJa?: string;
  address: string;
  areaSlug: string;      // -> Area.slug
  stationSlugs: string[]; // nearest stations -> Station.slug
  lat?: number;          // optional: station-level approx; map uses text query
  lng?: number;
  nearestStation: string;
  /** Minutes on foot from nearestStation. null = no source gives it (shown as no walk time). */
  walkMinutes: number | null;
  businessHours?: string;
  chainName?: string;
  priceBand?: "¥" | "¥¥" | "¥¥¥";
  googlePlaceId?: string; // the ONLY Google-derived field we store long-term

  // Utility layer — the stuff people actually search for.
  /** true = a source confirms it, false = a source says there is none, null = not confirmed. */
  hasWifi: boolean | null;
  wifiType: WifiType;
  /** true = a source confirms it, false = a source says there are none, null = not confirmed. */
  hasPower: boolean | null;
  powerDensity: PowerDensity;
  laptopFriendly: boolean;
  open24h?: boolean;    // open 24 hours (from data)
  openLate?: boolean;   // open past ~23:00 / overnight (incl. 24h)
  typicalBusyness?: "low" | "medium" | "high";

  description: string;    // original prose — never copied from a source
  photoUrl?: string;      // optional: a direct photo URL (overrides everything)
  hotpepperPhoto?: string; // optional: free HotPepper shop photo URL (hotlinked)
  hotpepperUrl?: string;   // optional: HotPepper shop page — REQUIRED link-back when the photo is shown
  lastChecked: string;    // ISO date -> freshness badge
  confidence: Confidence;
  sourceUrl?: string;
  instagram?: string;     // optional official Instagram URL
}

export interface Area {
  slug: string;
  name: string;
  city: CitySlug;
  introText: string;
  lat: number;
  lng: number;
}

export interface Station {
  slug: string;
  name: string;
  lineNames: string[];
  lat?: number;
  lng?: number;
  areaSlug: string;
}

// AND/OR filter model (plan §2.2)
export type MatchMode = "all" | "any";
export interface UtilityFilter {
  wifi: boolean;   // require Wi-Fi
  power: boolean;  // require outlets
  match: MatchMode; // how the two combine when both are on
}
