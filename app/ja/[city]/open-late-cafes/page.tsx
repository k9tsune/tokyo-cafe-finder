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
  title: `夜遅く、24時間営業の${c.nameJa}のカフェ（Wi-Fi・電源あり）`,
  description: "終電を逃した夜も安心。Wi-Fiと電源があり、夜遅くい24時間営業しているお店（マンガ喫茶、ファミレス、24時間スポット）をまとめました。確認日つき。",
  alternates: {
    canonical: `/ja/${c.slug}/open-late-cafes`,
    languages: {
      en: `/${c.slug}/open-late-cafes`,
      ja: `/ja/${c.slug}/open-late-cafes`,
      "x-default": `/${c.slug}/open-late-cafes`,
    },
  },
  openGraph: { locale: "ja_JP", url: `/ja/${c.slug}/open-late-cafes` },
  }, "ja");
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
      cityLabel={c.nameJa}
      locale="ja"
      slug="open-late-cafes"
      h1={`夜遅く、24時間営業の${c.nameJa}のカフェ`}
      intro="終電を逃した、あるいは夜まで作業したいとき。Wi-Fiと電源の両方があり、夜遅くまで、または24時間営業しているお店をまとめました。個室のあるマンガ喫茶（ネットカフェ）、ファミレス、24時間スポットなど、長い夜を安く快適に過ごせるお店が中心です。"
      venues={venues}
      limit={HUB_LIMIT}
      wards={hubWardLinks(c.slug, "open-late", "ja")}
      faq={[
        { q: `${c.nameJa}で深夜にWi-Fiと電源が使える場所は？`, a: "快活CLUB、自遊空間、バグースなどのマンガ喫茶（ネットカフェ）は24時間営業で、個室・無料Wi-Fi・電源があります。ジョナサン、ガスト、デニーズなどの深夜営業のファミレスや、一部の24時間マクドナルドも便利です。" },
        { q: "マンガ喫茶とは何ですか？", a: "マンガ喫茶（ネットカフェ）は、個室・フリードリンク・マンガ・インターネットが利用できるお店です。多くが24時間営業で、Wi-Fiと電源があり、数時間で1,500〜3,000円ほど。終電を逃したときに夜を明かす定番の場所です。" },
        { q: "これらのお店は24時間営業ですか？", a: `掲載中の${venues.length}店のうち${open24}店が24時間営業です。ほかは深夜（23時ごろ以降）まで営業しています。店舗や時期によって営業時間は変わるので、各ページとお店の情報を必ずご確認ください。` },
      ]}
    />
  );
}
