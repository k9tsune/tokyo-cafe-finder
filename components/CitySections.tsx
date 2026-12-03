import Link from "next/link";
import AreaCover from "@/components/AreaCover";
import { areaPhotoSrc } from "@/lib/media";
import { getAllAreas, getPopulatedCities, getVenuesByCity } from "@/lib/db";
import { getCity } from "@/lib/cities";
import { wardNameJa } from "@/lib/ward-ja";
import { t, localePath, type Locale } from "@/lib/i18n";

// Homepage body: one section per city, Tokyo first (registry order). Each has
// its ward cards, its feature pages, and links to its hub and map.
//
// Tokyo SEO: this keeps every link the old Tokyo-only homepage had — all 23
// ward cards and the three Tokyo feature pages, with the same anchor text — so
// Tokyo pages lose no internal links. A new city gets the same set
// automatically once it has cafes.
const FEATURE_LINKS = [
  { path: "free-wifi-cafes", en: "Free Wi-Fi cafes", enSub: "Get online without spending much" },
  { path: "cafes-with-power-outlets", en: "Cafes with power outlets", enSub: "Keep your laptop and phone charged" },
  { path: "cafes-with-wifi-and-power", en: "Wi-Fi + outlets (work cafes)", enSub: "The full setup for a real work session" },
] as const;

export default function CitySections({ locale = "en" }: { locale?: Locale }) {
  const ja = locale === "ja";
  const hub = t("ja").page.hub;
  const areas = getAllAreas();

  return (
    <>
      {getPopulatedCities().map((slug) => {
        const c = getCity(slug)!;
        const name = ja ? c.nameJa : c.name;
        const cityAreas = areas.filter((a) => a.city === slug);
        const count = getVenuesByCity(slug).length;
        const mapPath = slug === "tokyo" ? "/map" : `/${slug}/map`;
        const jaFeature = [hub.freeWifi, hub.withOutlets, hub.wifiAndPower];

        return (
          <section key={slug} className="city-section" aria-labelledby={`city-${slug}`}>
            <h2 id={`city-${slug}`}>
              {name}
              <span className="city-count">
                {ja ? `${cityAreas.length}エリア・${count}件` : `${count} cafes in ${cityAreas.length} areas`}
              </span>
            </h2>

            <div className="card-grid">
              {cityAreas.map((a) => (
                <Link prefetch={false} key={a.slug} href={localePath(`/${slug}/${a.slug}`, locale)} className="has-cover">
                  <AreaCover slug={a.slug} name={a.name} photo={areaPhotoSrc(a.slug)} city={c.name} />
                  <div className="cover-text">
                    <strong>{ja ? wardNameJa(a.slug, a.name) : a.name}</strong>
                    <div className="muted" style={{ fontSize: ".82rem" }}>
                      {ja ? hub.cardSub : "Cafes with Wi-Fi & outlets"}
                    </div>
                  </div>
                </Link>
              ))}
            </div>

            <div className="card-grid city-features">
              {FEATURE_LINKS.map((f, i) => (
                <Link prefetch={false} key={f.path} href={localePath(`/${slug}/${f.path}`, locale)}>
                  <strong>{ja ? `${name}の${jaFeature[i]}` : f.en}</strong>
                  {!ja && <div className="muted" style={{ fontSize: ".82rem" }}>{f.enSub}</div>}
                </Link>
              ))}
            </div>

            <p className="city-links">
              <Link prefetch={false} href={localePath(`/${slug}`, locale)}>
                {ja ? `${name}のエリア・駅をすべて見る →` : `All ${name} areas & stations →`}
              </Link>
              <Link prefetch={false} href={localePath(mapPath, locale)}>
                {ja ? `${name}の地図 →` : `${name} map →`}
              </Link>
            </p>
          </section>
        );
      })}
    </>
  );
}
