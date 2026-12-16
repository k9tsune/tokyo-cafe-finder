// JSON-LD (schema.org) builders. Emitted in a <script type="application/ld+json">
// on each page so Google understands the cafe facts and the list structure.

import type { Venue, Area, Station } from "./types";
import { SITE } from "./site";

export function cafeJsonLd(v: Venue, city = "Tokyo") {
  // Only state what a source confirms; an unconfirmed feature is left out.
  const amenities = [
    ...(v.hasWifi === null ? [] : [{ "@type": "LocationFeatureSpecification", name: "Wi-Fi", value: v.hasWifi }]),
    ...(v.hasPower === null ? [] : [{ "@type": "LocationFeatureSpecification", name: "Power outlets", value: v.hasPower }]),
  ];
  return {
    "@context": "https://schema.org",
    "@type": "CafeOrCoffeeShop",
    name: v.name,
    description: v.description,
    address: { "@type": "PostalAddress", streetAddress: v.address, addressLocality: city, addressCountry: "JP" },
    ...(typeof v.lat === "number" && typeof v.lng === "number"
      ? { geo: { "@type": "GeoCoordinates", latitude: v.lat, longitude: v.lng } }
      : {}),
    ...(v.businessHours ? { openingHours: v.businessHours } : {}),
    ...(amenities.length ? { amenityFeature: amenities } : {}),
    // Freshness signal — AI engines (Gemini / AI Overviews) weight dateModified.
    dateModified: v.lastChecked,
    url: `${SITE.url}/cafe/${v.slug}`,
  };
}

// FAQPage schema — one of the highest-value formats for getting extracted and
// cited by Gemini / AI Overviews, because it maps a question directly to an
// answer the model can lift. Built from the venue's own verified facts.
export function cafeFaqJsonLd(v: Venue) {
  const qa: { q: string; a: string }[] = [
    {
      q: `Does ${v.name} have Wi-Fi?`,
      a: v.hasWifi
        ? `Yes — ${v.name} has ${v.wifiType === "free" ? "free" : v.wifiType} Wi-Fi (last checked ${v.lastChecked}).`
        : v.hasWifi === null
          ? `Not confirmed — none of the sources we checked says whether ${v.name} has customer Wi-Fi (last checked ${v.lastChecked}).`
          : `No — ${v.name} does not offer customer Wi-Fi (last checked ${v.lastChecked}).`,
    },
    {
      q: `Does ${v.name} have power outlets?`,
      a: v.hasPower
        ? `Yes — ${v.name} has power outlets (${v.powerDensity === "many" ? "at many seats" : v.powerDensity === "some" ? "at some seats" : "at the counter"}), last checked ${v.lastChecked}.`
        : v.hasPower === null
          ? `Not confirmed — none of the sources we checked says whether ${v.name} has power outlets for customers (last checked ${v.lastChecked}).`
          : `No — ${v.name} does not have usable power outlets for customers (last checked ${v.lastChecked}).`,
    },
    {
      q: `Is ${v.name} a good place to work on a laptop?`,
      a: v.laptopFriendly
        ? `Yes — with ${v.hasWifi === null ? "Wi-Fi not confirmed" : v.hasWifi ? "Wi-Fi" : "no Wi-Fi"} and ${v.hasPower === null ? "outlets not confirmed" : v.hasPower ? "power outlets" : "no outlets"}, it works for a laptop session near ${v.nearestStation}.`
        : `It's better for a short visit than a long work session — ${v.hasPower === false ? "no outlets, " : v.hasPower === null ? "outlets aren't confirmed, " : ""}and it can be busy.`,
    },
  ];
  return faqJsonLd(qa);
}

export function faqJsonLd(qa: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: qa.map((x) => ({
      "@type": "Question",
      name: x.q,
      acceptedAnswer: { "@type": "Answer", text: x.a },
    })),
  };
}

export function areaListJsonLd(area: Area, venues: Venue[], city = "Tokyo") {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `Cafes with Wi-Fi & power outlets in ${area.name}, ${city}`,
    itemListElement: venues.map((v, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: `${SITE.url}/cafe/${v.slug}`,
      name: v.name,
    })),
  };
}

export function stationListJsonLd(station: Station, venues: Venue[]) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `Laptop-friendly cafes near ${station.name}`,
    itemListElement: venues.map((v, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: `${SITE.url}/cafe/${v.slug}`,
      name: v.name,
    })),
  };
}

export function breadcrumbJsonLd(items: { name: string; url: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: `${SITE.url}${it.url}`,
    })),
  };
}

export function articleJsonLd(a: { title: string; description: string; url: string; date: string }) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: a.title,
    description: a.description,
    datePublished: a.date,
    dateModified: a.date,
    mainEntityOfPage: `${SITE.url}${a.url}`,
    author: { "@type": "Organization", name: SITE.name },
    publisher: { "@type": "Organization", name: SITE.name },
  };
}

export function JsonLd({ data }: { data: object }) {
  // Escape characters that could break out of the <script> tag. Cafe descriptions
  // are auto-published by the weekly research pipeline, so treat them as untrusted.
  const json = JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
  return (
    <script
      type="application/ld+json"
      // eslint-disable-next-line react/no-danger
      dangerouslySetInnerHTML={{ __html: json }}
    />
  );
}
