import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import FilterableCafeList from "@/components/FilterableCafeList";
import AreaCover from "@/components/AreaCover";
import { getAllAreas, getArea, getVenuesByArea } from "@/lib/db";
import { getCity } from "@/lib/cities";
import { areaPhotoSrc, areaPhotoMeta } from "@/lib/media";
import { breadcrumbJsonLd, faqJsonLd, JsonLd } from "@/lib/schema-org";
import { t } from "@/lib/i18n";
import { wardNameJa, wardIntroJa } from "@/lib/ward-ja";
import { counts, checkedLabel, FEATURES, FEATURE_META, filterByFeature, MIN_FEATURE_VENUES } from "@/lib/seo";
import { withSocial } from "@/lib/social";

const d = t("ja");
export const dynamicParams = false;

export function generateStaticParams() {
  // Pair each ward with its OWN city, never the cross product — so
  // /osaka/shinjuku is never generated.
  return getAllAreas().map((a) => ({ city: a.city, area: a.slug }));
}

export function generateMetadata({ params }: { params: { city: string; area: string } }): Metadata {
  const cty = getCity(params.city);
  const area = getArea(params.area);
  if (!cty || !area || area.city !== cty.slug) return {};
  const name = wardNameJa(area.slug, area.name);
  const venues = getVenuesByArea(area.slug);
  const c = counts(venues);
  const checked = checkedLabel(venues, "ja");
  const jaTitle = `${name}で作業できるカフェ${c.total}件`;
  const jaDesc = `${name}で作業できるカフェ${c.total}件。Wi-Fi ${c.wifi}件、電源 ${c.power}件、両方そろうお店 ${c.both}件${c.late ? `、夜遅くまで ${c.late}件` : ""}。駅や条件でしぼり込めます。${checked ? `${checked}確認。` : ""}`;
  return withSocial({
    title: jaTitle,
    description: jaDesc,
    alternates: {
      canonical: `/ja/${cty.slug}/${area.slug}`,
      languages: { en: `/${cty.slug}/${area.slug}`, ja: `/ja/${cty.slug}/${area.slug}`, "x-default": `/${cty.slug}/${area.slug}` },
    },
    openGraph: { title: jaTitle, description: jaDesc, locale: "ja_JP", url: `/ja/${cty.slug}/${area.slug}` },
  }, "ja");
}

export default function AreaPageJa({ params }: { params: { city: string; area: string } }) {
  const cty = getCity(params.city);
  const area = getArea(params.area);
  if (!cty || !area || area.city !== cty.slug) notFound();
  const name = wardNameJa(area.slug, area.name);
  const venues = getVenuesByArea(area.slug);
  const nm = (list: typeof venues) => list.map((v) => v.nameJa || v.name);

  const freeWifi = nm(venues.filter((v) => v.hasWifi && v.wifiType === "free"));
  const withPower = nm(venues.filter((v) => v.hasPower));
  const withBoth = nm(venues.filter((v) => v.hasWifi && v.hasPower));
  const sample = (arr: string[]) => arr.slice(0, 5).join("、") + (arr.length > 5 ? `ほか${arr.length - 5}件` : "");

  const faq = [
    {
      q: `${name}で無料Wi-Fiが使えるカフェは何件ありますか？`,
      a: freeWifi.length ? `${name}では${freeWifi.length}件が無料Wi-Fiに対応しています（${sample(freeWifi)}など）。上の絞り込みからすべて確認できます。` : `現在、${name}で無料Wi-Fi対応のカフェはありません。`,
    },
    {
      q: `${name}で電源（コンセント）が使えるカフェは何件ありますか？`,
      a: withPower.length ? `${name}では${withPower.length}件で電源が使えます（${sample(withPower)}など）。上の「電源」で絞り込めます。` : `現在、${name}で掲載中の電源のあるカフェはありません。`,
    },
    {
      q: `${name}でWi-Fiと電源の両方が使えるカフェは？`,
      a: withBoth.length ? `${name}では${withBoth.length}件でWi-Fiと電源の両方が使えます（${sample(withBoth)}など）。` : `現在、${name}で両方がそろうカフェはありません。`,
    },
  ];

  const m = areaPhotoMeta(area.slug);

  return (
    <div>
      <JsonLd data={breadcrumbJsonLd([
        { name: d.page.common.home, url: "/ja" },
        { name: cty.nameJa, url: `/ja/${cty.slug}` },
        { name, url: `/ja/${cty.slug}/${area.slug}` },
      ])} />
      <JsonLd data={faqJsonLd(faq)} />

      <p className="breadcrumb">
        <Link prefetch={false} href="/ja">{d.page.common.home}</Link> / <Link prefetch={false} href={`/ja/${cty.slug}`}>{cty.nameJa}</Link> / {name}
      </p>
      {areaPhotoSrc(area.slug) && (
        <>
          <AreaCover slug={area.slug} name={name} photo={areaPhotoSrc(area.slug)} city={cty.nameJa} banner />
          {m && <p className="page-photo-credit">写真：{m.title}（{m.author}）</p>}
        </>
      )}
      <h1>{d.page.area.h1(name)}</h1>
      <p className="lede">{wardIntroJa(area.slug, name)}</p>

      {(() => {
        // 区×条件ページ（該当店舗が一定数あるものだけ）への内部リンク。
        const avail = FEATURES.map((f) => ({ f, n: filterByFeature(venues, f).length })).filter((x) => x.n >= MIN_FEATURE_VENUES);
        if (!avail.length) return null;
        return (
          <div className="card-grid" style={{ margin: "16px 0" }}>
            {avail.map(({ f, n }) => (
              <Link key={f} href={`/ja/${cty.slug}/${area.slug}/${f}`} prefetch={false}>
                <strong>{name}の{FEATURE_META[f].ja.label}</strong>
                <div className="muted" style={{ fontSize: ".82rem" }}>{n}件</div>
              </Link>
            ))}
          </div>
        );
      })()}

      <FilterableCafeList venues={venues} locale="ja" />
    </div>
  );
}
