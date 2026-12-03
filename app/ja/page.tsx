import type { Metadata } from "next";
import HomeSearch from "@/components/HomeSearch";
import NearMeButton from "@/components/NearMeButton";
import CitySections from "@/components/CitySections";
import { getAllDestinations, getAllVenues } from "@/lib/db";
import { cityList } from "@/lib/home";
import { t } from "@/lib/i18n";
import { withSocial } from "@/lib/social";

const d = t("ja");

// 日本全体のトップページ（都市ごとのセクション。東京が先頭）。東京の各ページの
// URL・タイトル・見出しは変えず、旧トップにあった東京へのリンクもすべて残す。
export function generateMetadata(): Metadata {
  const n = getAllVenues().length;
  const cities = cityList("ja");
  return withSocial({
    // absolute: the layout's "· WorkingCafes" suffix would repeat the brand.
    title: { absolute: d.page.home.metaTitle(cities) },
    description: d.page.home.metaDescription(cities, n),
    alternates: {
      canonical: "/ja",
      languages: { en: "/", ja: "/ja", "x-default": "/" },
    },
  }, "ja");
}

export default function HomePageJa() {
  const destinations = getAllDestinations();

  return (
    <div>
      <section className="hero">
        <h1>{d.page.home.h1}</h1>
        <p className="lede">{d.page.home.lede(cityList("ja"))}</p>

        <HomeSearch destinations={destinations} locale="ja" />
        <div className="hero-actions">
          <NearMeButton charge locale="ja" />
          <NearMeButton locale="ja" />
        </div>
      </section>

      <CitySections locale="ja" />
    </div>
  );
}
