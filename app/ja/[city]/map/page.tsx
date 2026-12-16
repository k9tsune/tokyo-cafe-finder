import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import MapView, { type MapPoint } from "@/components/MapView";
import { getPopulatedCities, getVenuesByCity } from "@/lib/db";
import { getCity } from "@/lib/cities";
import { withSocial } from "@/lib/social";

// 都市ごとの地図ページ。東京は従来の /ja/map のまま（URL・タイトルを変えず検索の
// 実績を守る）。それ以外の都市は /ja/<city>/map。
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
    title: `電源・Wi-Fiのある${c.nameJa}のカフェの地図`,
    description: `${c.nameJa}で電源やWi-Fiが使えるカフェを、地図から探せます。緑のピンはWi-Fiと電源の両方があるお店です。`,
    alternates: {
      canonical: `/ja/${c.slug}/map`,
      languages: { en: `/${c.slug}/map`, ja: `/ja/${c.slug}/map`, "x-default": `/${c.slug}/map` },
    },
  }, "ja");
}

export default function CityMapPageJa({ params }: { params: { city: string } }) {
  const c = getCity(params.city);
  if (!c || c.slug === "tokyo") notFound();
  const points: MapPoint[] = getVenuesByCity(c.slug)
    .filter((v) => typeof v.lat === "number" && typeof v.lng === "number")
    .map((v) => ({
      slug: v.slug,
      name: v.nameJa || v.name,
      lat: v.lat as number,
      lng: v.lng as number,
      wifi: v.hasWifi === true,
      power: v.hasPower === true,
      hours: v.businessHours,
    }));

  return (
    <div>
      <p className="breadcrumb">
        <Link prefetch={false} href="/ja">ホーム</Link> / <Link prefetch={false} href={`/ja/${c.slug}`}>{c.nameJa}</Link> / 地図
      </p>
      <h1>作業できる{c.nameJa}のカフェの地図</h1>
      <p className="lede">
        {c.nameJa}のカフェを一つの地図に。ピンをタップすると詳細が表示されます。<strong>緑</strong>＝Wi-Fi＋電源、
        <strong>オレンジ</strong>＝電源、<strong>青</strong>＝Wi-Fi。現在地ボタンで近くのお店を探せます。
      </p>

      <div className="map-legend">
        <span><i className="map-pin both" aria-hidden="true" /> Wi-Fi＋電源</span>
        <span><i className="map-pin power" aria-hidden="true" /> 電源</span>
        <span><i className="map-pin wifi" aria-hidden="true" /> Wi-Fi</span>
      </div>

      <MapView
        points={points}
        locale="ja"
        center={[c.lng, c.lat]}
        zoom={c.zoom}
        label={`${c.nameJa}のWi-Fi・電源のあるカフェの地図`}
      />

      <p className="muted" style={{ marginTop: 12 }}>
        位置情報のある{points.length}件のカフェを表示しています。正確な座標が追加されると、さらに増えていきます。
      </p>
    </div>
  );
}
