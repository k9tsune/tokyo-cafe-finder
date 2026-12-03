import type { Metadata } from "next";
import { notFound } from "next/navigation";
import FeatureHubPage from "@/components/FeatureHubPage";
import { getPopulatedCities } from "@/lib/db";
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
  title: `電源・Wi-Fiのある${c.nameJa}のカフェ（作業向け）`,
  description: `無料Wi-Fiと電源の両方がそろう、${c.nameJa}の作業向けカフェ。確認日つきで掲載しています。エリアや駅からしぼり込めます。`,
  alternates: {
    canonical: `/ja/${c.slug}/cafes-with-wifi-and-power`,
    languages: {
      en: `/${c.slug}/cafes-with-wifi-and-power`,
      ja: `/ja/${c.slug}/cafes-with-wifi-and-power`,
      "x-default": `/${c.slug}/cafes-with-wifi-and-power`,
    },
  },
  openGraph: { locale: "ja_JP", url: `/ja/${c.slug}/cafes-with-wifi-and-power` },
  }, "ja");
}

export default function Page({ params }: { params: { city: string } }) {
  const c = getCity(params.city);
  if (!c) notFound();
  const venues = cityHubVenues(c.slug, "wifi-and-power");
  const names = venues.map((v) => v.nameJa || v.name);
  return (
    <FeatureHubPage
      city={c.slug}
      cityLabel={c.nameJa}
      locale="ja"
      slug="cafes-with-wifi-and-power"
      h1={`電源・Wi-Fiのある${c.nameJa}のカフェ`}
      intro={`無料Wi-Fiと電源の両方がそろう、作業にぴったりの${c.nameJa}のカフェをまとめました。この組み合わせはいちばん見つかりにくいので、店舗ごとに確認し、確認日を掲載しています。`}
      venues={venues}
      limit={HUB_LIMIT}
      wards={hubWardLinks(c.slug, "wifi-and-power", "ja")}
      faq={[
        { q: `Wi-Fiと電源の両方が使える${c.nameJa}のカフェはどこですか？`, a: names.length ? `${namesSentence(names, "ja")}でWi-Fiと電源の両方が使えます。` : "現在、掲載中のカフェはありません。" },
        { q: `${c.nameJa}でノートパソコン作業に向いたカフェは？`, a: "Wi-Fiと電源の両方があり、ノートパソコン利用に向いたお店を選ぶのがおすすめです。このページの掲載店はまさにその条件で選んでいます。" },
      ]}
    />
  );
}
