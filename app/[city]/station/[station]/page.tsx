import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import FilterableCafeList from "@/components/FilterableCafeList";
import ComparisonTable from "@/components/ComparisonTable";
import AreaCover from "@/components/AreaCover";
import { stationPhotoSrc, stationPhotoMeta } from "@/lib/media";
import { getAllStations, getStation, getVenuesByStation, cityOfArea } from "@/lib/db";
import { getCity } from "@/lib/cities";
import { stationListJsonLd, breadcrumbJsonLd, JsonLd } from "@/lib/schema-org";
import { counts, checkedLabel } from "@/lib/seo";
import { withSocial } from "@/lib/social";

export const dynamicParams = false;

export function generateStaticParams() {
  // A station belongs to the city of its ward.
  return getAllStations().map((s) => ({ city: cityOfArea(s.areaSlug), station: s.slug }));
}

export function generateMetadata({ params }: { params: { city: string; station: string } }): Metadata {
  const cty = getCity(params.city);
  const s = getStation(params.station);
  if (!cty || !s || cityOfArea(s.areaSlug) !== cty.slug) return {};
  const venues = getVenuesByStation(s.slug);
  const c = counts(venues);
  // walkMinutes is the walk to the cafe's own nearest station (stationSlugs[0]), so only
  // cafes whose nearest station is this one count. null means "not known", so leave those out.
  const walks = venues
    .filter((v) => v.stationSlugs[0] === s.slug)
    .map((v) => v.walkMinutes)
    .filter((m): m is number => m != null && m > 0);
  const nearest = walks.length ? Math.min(...walks) : 0;
  const checked = checkedLabel(venues, "en");
  return withSocial({
    title: `${c.total} laptop-friendly cafes near ${s.name}`,
    description: `${c.both} with both Wi-Fi and power outlets${nearest > 0 ? `, closest ${nearest} min walk` : ""}. Sorted by distance from ${s.name}.${checked ? ` Checked ${checked}.` : ""}`,
    alternates: {
      canonical: `/${cty.slug}/station/${s.slug}`,
      languages: { en: `/${cty.slug}/station/${s.slug}`, ja: `/ja/${cty.slug}/station/${s.slug}`, "x-default": `/${cty.slug}/station/${s.slug}` },
    },
  }, "en");
}

export default function StationPage({ params }: { params: { city: string; station: string } }) {
  const cty = getCity(params.city);
  const s = getStation(params.station);
  if (!cty || !s || cityOfArea(s.areaSlug) !== cty.slug) notFound();
  const venues = getVenuesByStation(s.slug);

  return (
    <div>
      <JsonLd data={breadcrumbJsonLd([
        { name: "Home", url: "/" },
        { name: cty.name, url: `/${cty.slug}` },
        { name: s.name, url: `/${cty.slug}/station/${s.slug}` },
      ])} />
      <JsonLd data={stationListJsonLd(s, venues)} />

      <p className="breadcrumb"><Link prefetch={false} href="/">Home</Link> / <Link prefetch={false} href={`/${cty.slug}`}>{cty.name}</Link> / {s.name}</p>
      {stationPhotoSrc(s.slug) && (
        <>
          <AreaCover slug={s.slug} name={s.name} photo={stationPhotoSrc(s.slug)} city={cty.name} banner />
          {(() => {
            const m = stationPhotoMeta(s.slug);
            if (m) return <p className="page-photo-credit">{m.title}</p>;
            return null;
          })()}
        </>
      )}
      <h1>Laptop-friendly cafes near {s.name}</h1>
      <p className="lede">
        Cafes within a short walk of {s.name} ({s.lineNames.join(", ")}), sorted by distance.
        Filter for Wi-Fi, power outlets, or both.
      </p>

      <FilterableCafeList venues={venues} />

      <h2>Cafes near {s.name} at a glance</h2>
      <ComparisonTable venues={venues} caption={`Wi-Fi and power outlets near ${s.name}`} />
    </div>
  );
}
