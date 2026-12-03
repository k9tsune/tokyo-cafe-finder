import type { Metadata } from "next";
import { notFound } from "next/navigation";
import FeatureHubPage from "@/components/FeatureHubPage";
import { getPopulatedCities, getVenuesByCity, sortForWork } from "@/lib/db";
import { cityHubVenues, hubWardLinks, namesSentence, HUB_LIMIT } from "@/lib/hubs";
import { getCity } from "@/lib/cities";
import { withSocial } from "@/lib/social";

export const dynamicParams = false;

export function generateStaticParams() {
  // Only cities that actually have cafes. A city page with no venues is a
  // thin page, so Osaka simply does not exist as a route until its data lands.
  return getPopulatedCities().map((city) => ({ city }));
}

export function generateMetadata({ params }: { params: { city: string } }): Metadata {
  const c = getCity(params.city);
  if (!c) return {};
  return withSocial({
  title: `Open late & 24-hour cafes in ${c.name} (Wi-Fi + power)`,
  description:
    `Stranded in ${c.name} at night? Places open late or 24 hours with Wi-Fi and power outlets, including manga/internet cafes, family restaurants and 24-hour spots. Checked and dated.`,
  alternates: { canonical: `/${c.slug}/open-late-cafes` },
  }, "en");
}

export default function Page({ params }: { params: { city: string } }) {
  const c = getCity(params.city);
  if (!c) notFound();
  // 24-hour places first, then best for working (the sort is stable).
  const venues = sortForWork(getVenuesByCity(c.slug).filter((v) => v.openLate && v.hasPower))
    .sort((a, b) => Number(!!b.open24h) - Number(!!a.open24h));

  const open24 = venues.filter((v) => v.open24h).length;

  return (
    <FeatureHubPage
      city={c.slug}
      cityLabel={c.name}
      slug="open-late-cafes"
      h1={`Open late & 24-hour cafes in ${c.name}`}
      intro={`Missed the last train, or working late? These ${c.name} places stay open late or around the clock and have both Wi-Fi and power outlets, so you can charge up and get online when everything else is shut. Many are manga kissa (manga and internet cafes with private booths), family restaurants, and 24-hour spots that are cheap and comfortable for a long night.`}
      venues={venues}
      limit={HUB_LIMIT}
      wards={hubWardLinks(c.slug, "open-late", "en")}
      faq={[
        {
          q: `Where can I go in ${c.name} late at night with Wi-Fi and a power outlet?`,
          a: "Manga kissa (manga/internet cafes) like Kaikatsu Club, Jiyu Kukan, and Bagus are open 24 hours with private booths, free Wi-Fi and outlets. Late-night family restaurants such as Jonathan's, Gusto and Denny's, plus some 24-hour McDonald's, also work.",
        },
        {
          q: "What is a manga kissa?",
          a: "A manga kissa (also called a net cafe) is a cafe with private booths, free drinks, manga and internet access. Most are open 24 hours, have Wi-Fi and power outlets, and cost roughly ¥1,500 to ¥3,000 for a few hours, so they are a common place to wait out the night if you miss the last train.",
        },
        {
          q: "Are these places open 24 hours?",
          a: `${open24} of the ${venues.length} in our listings are open 24 hours. The rest close late (around or after 11pm). Always check the individual listing and the venue's own hours, since branches vary and hours can change.`,
        },
      ]}
    />
  );
}
