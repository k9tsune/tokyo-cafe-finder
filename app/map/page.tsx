import type { Metadata } from "next";
import Link from "next/link";
import MapView, { type MapPoint } from "@/components/MapView";
import { getVenuesByCity } from "@/lib/db";
import { withSocial } from "@/lib/social";

export const metadata: Metadata = withSocial({
  title: "Map of Tokyo cafes with Wi-Fi & power outlets",
  description:
    "An interactive map of Tokyo cafes where you can charge your phone or laptop and get online — green pins have both Wi-Fi and power outlets.",
  alternates: { canonical: "/map", languages: { en: "/map", ja: "/ja/map", "x-default": "/map" } },
}, "en");

export default function MapPage() {
  // Tokyo's map: Tokyo cafes only (each other city has its own /<city>/map).
  const points: MapPoint[] = getVenuesByCity("tokyo")
    .filter((v) => typeof v.lat === "number" && typeof v.lng === "number")
    .map((v) => ({
      slug: v.slug,
      name: v.name,
      lat: v.lat as number,
      lng: v.lng as number,
      wifi: v.hasWifi === true,
      power: v.hasPower === true,
      hours: v.businessHours,
    }));

  return (
    <div>
      <p className="breadcrumb"><Link prefetch={false} href="/">Home</Link> / Map</p>
      <h1>Map of Tokyo work-friendly cafes</h1>
      <p className="lede">
        Every cafe on one map. Tap a pin for details — <strong>green</strong> = Wi-Fi and power
        outlets, <strong>amber</strong> = outlets, <strong>blue</strong> = Wi-Fi. Use the location
        button to find what&apos;s near you.
      </p>

      <div className="map-legend">
        <span><i className="map-pin both" aria-hidden="true" /> Wi-Fi + outlets</span>
        <span><i className="map-pin power" aria-hidden="true" /> Outlets</span>
        <span><i className="map-pin wifi" aria-hidden="true" /> Wi-Fi</span>
      </div>

      <MapView points={points} />

      <p className="muted" style={{ marginTop: 12 }}>
        Showing {points.length} cafes with mapped locations. More appear as listings are enriched
        with precise coordinates.
      </p>
    </div>
  );
}
