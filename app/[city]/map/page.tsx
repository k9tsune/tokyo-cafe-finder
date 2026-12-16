import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import MapView, { type MapPoint } from "@/components/MapView";
import { getPopulatedCities, getVenuesByCity } from "@/lib/db";
import { getCity } from "@/lib/cities";
import { withSocial } from "@/lib/social";

// One map page per city. Tokyo keeps its original /map (same URL and title, so
// its search history is untouched); every other city gets /<city>/map.
export const dynamicParams = false;

export function generateStaticParams() {
  return getPopulatedCities()
    .filter((c) => c !== "tokyo")
    .map((city) => ({ city }));
}

export function generateMetadata({ params }: { params: { city: string } }): Metadata {
  const c = getCity(params.city);
  if (!c || c.slug === "tokyo") return {};
  return withSocial({
    title: `Map of ${c.name} cafes with Wi-Fi & power outlets`,
    description: `An interactive map of ${c.name} cafes where you can charge your phone or laptop and get online — green pins have both Wi-Fi and power outlets.`,
    alternates: {
      canonical: `/${c.slug}/map`,
      languages: { en: `/${c.slug}/map`, ja: `/ja/${c.slug}/map`, "x-default": `/${c.slug}/map` },
    },
  }, "en");
}

export default function CityMapPage({ params }: { params: { city: string } }) {
  const c = getCity(params.city);
  if (!c || c.slug === "tokyo") notFound();
  const points: MapPoint[] = getVenuesByCity(c.slug)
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
      <p className="breadcrumb">
        <Link prefetch={false} href="/">Home</Link> / <Link prefetch={false} href={`/${c.slug}`}>{c.name}</Link> / Map
      </p>
      <h1>Map of {c.name} work-friendly cafes</h1>
      <p className="lede">
        Every {c.name} cafe on one map. Tap a pin for details — <strong>green</strong> = Wi-Fi and
        power outlets, <strong>amber</strong> = outlets, <strong>blue</strong> = Wi-Fi. Use the
        location button to find what&apos;s near you.
      </p>

      <div className="map-legend">
        <span><i className="map-pin both" aria-hidden="true" /> Wi-Fi + outlets</span>
        <span><i className="map-pin power" aria-hidden="true" /> Outlets</span>
        <span><i className="map-pin wifi" aria-hidden="true" /> Wi-Fi</span>
      </div>

      <MapView
        points={points}
        center={[c.lng, c.lat]}
        zoom={c.zoom}
        label={`Map of ${c.name} cafes with Wi-Fi and power outlets`}
      />

      <p className="muted" style={{ marginTop: 12 }}>
        Showing {points.length} cafes with mapped locations. More appear as listings are enriched
        with precise coordinates.
      </p>
    </div>
  );
}
