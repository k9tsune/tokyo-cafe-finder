import Link from "next/link";
import type { Metadata } from "next";
import type { CSSProperties, ReactNode } from "react";
import { notFound } from "next/navigation";
import CafeMap from "@/components/CafeMap";
import CafeCover from "@/components/CafeCover";
import PlacePhoto from "@/components/PlacePhoto";
import CafeInstagram from "@/components/CafeInstagram";
import { WifiBadge, PowerBadge, FreshnessBadge } from "@/components/badges";
import { getAllVenues, getVenue, getArea, getStation, cityOfArea } from "@/lib/db";
import { getCity, DEFAULT_CITY } from "@/lib/cities";
import { categoryImageFor } from "@/lib/cafe-image";
import { showsGooglePhoto } from "@/lib/places";
import { cafeAccess, cafeMenu } from "@/lib/cafe-details";
import { cafeJsonLd, cafeFaqJsonLd, breadcrumbJsonLd, JsonLd } from "@/lib/schema-org";
import { amenityEn, walkEn, checkedLabel } from "@/lib/seo";
import { withSocial } from "@/lib/social";

export const dynamicParams = false;

// Shared inline styles for the framed "Getting there" / "Menu" cards. Inlined
// (referencing theme CSS variables) so they stay correct in light and dark mode.
const detailCard: CSSProperties = {
  margin: "20px 0",
  padding: "16px 20px",
  background: "var(--surface)",
  border: "1px solid var(--line)",
  borderRadius: "var(--radius)",
  boxShadow: "var(--shadow-sm)",
};
const detailHead: CSSProperties = { margin: "0 0 8px", fontSize: "1.15rem" };
const detailMeta: CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: "6px 8px",
  fontSize: ".78rem",
  color: "var(--muted)",
  margin: "14px 0 0",
  paddingTop: "10px",
  borderTop: "1px solid var(--line)",
};
const checkMark: CSSProperties = { color: "var(--yes-fg)", fontWeight: 800 };
const srcPill: CSSProperties = {
  padding: "2px 9px",
  borderRadius: "var(--radius-pill)",
  background: "var(--surface-2)",
  fontWeight: 600,
};

export function generateStaticParams() {
  return getAllVenues().map((v) => ({ slug: v.slug }));
}

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const v = getVenue(params.slug);
  if (!v) return {};
  // Lead with what's true and useful — never open with "no Wi-Fi" (see lib/seo.ts).
  const amenity = amenityEn(v);
  const walk = walkEn(v);
  const title = amenity ? `${v.name} — ${amenity}, ${walk}` : `${v.name} — cafe near ${v.nearestStation}`;
  const wifiTxt = v.hasWifi === null ? "Wi-Fi not confirmed" : v.hasWifi ? (v.wifiType === "free" ? "Free Wi-Fi" : "Paid Wi-Fi") : "No Wi-Fi";
  const powerTxt = v.hasPower === null ? "outlets not confirmed" : v.hasPower ? `outlets (${v.powerDensity})` : "no outlets";
  const checked = checkedLabel([v], "en");
  const description = [
    `${wifiTxt}, ${powerTxt}`,
    walk.charAt(0).toUpperCase() + walk.slice(1),
    v.businessHours || "",
    checked ? `Checked ${checked}` : "",
  ]
    .filter(Boolean)
    .join(". ") + ".";
  return withSocial({
    title,
    description,
    alternates: { canonical: `/cafe/${v.slug}`, languages: { en: `/cafe/${v.slug}`, ja: `/ja/cafe/${v.slug}`, "x-default": `/cafe/${v.slug}` } },
  }, "en");
}

export default function CafePage({ params }: { params: { slug: string } }) {
  const v = getVenue(params.slug);
  if (!v) notFound();
  const area = getArea(v.areaSlug);
  // A cafe's breadcrumb belongs to ITS city, not the flagship.
  const cty = getCity(cityOfArea(v.areaSlug)) ?? getCity(DEFAULT_CITY)!;
  const access = cafeAccess(v.slug);
  const menu = cafeMenu(v.slug);

  const faq = cafeFaqJsonLd(v);
  // The free cover + its credit. For a cafe with a stored Google place ID (and
  // photos switched on), PlacePhoto may swap it for a live Google photo.
  const googlePhoto = showsGooglePhoto(v);
  const withGooglePhoto = (cover: ReactNode) =>
    googlePhoto ? (
      <PlacePhoto slug={v.slug} alt={`${v.name} — cafe near ${v.nearestStation}`}>{cover}</PlacePhoto>
    ) : (
      cover
    );

  return (
    <div>
      <JsonLd data={breadcrumbJsonLd([
        { name: "Home", url: "/" },
        { name: cty.name, url: `/${cty.slug}` },
        ...(area ? [{ name: area.name, url: `/${cty.slug}/${area.slug}` }] : []),
        { name: v.name, url: `/cafe/${v.slug}` },
      ])} />
      <JsonLd data={cafeJsonLd(v, cty.name)} />
      <JsonLd data={faq} />

      <p className="breadcrumb">
        <Link prefetch={false} href="/">Home</Link> / <Link prefetch={false} href={`/${cty.slug}`}>{cty.name}</Link>
        {area && <> / <Link prefetch={false} href={`/${cty.slug}/${area.slug}`}>{area.name}</Link></>} / {v.name}
      </p>

      {withGooglePhoto(<>
      <CafeCover v={v} tall />
      {v.hotpepperPhoto && v.hotpepperUrl ? (
        <p className="photo-credit">
          Photo &amp; details via{" "}
          <a href={v.hotpepperUrl} target="_blank" rel="noopener noreferrer">
            ホットペッパーグルメ
          </a>
        </p>
      ) : !v.photoUrl && !v.hotpepperPhoto ? (() => {
        const c = categoryImageFor(v.name, v.nameJa, v.slug);
        if (!c) return null;
        return (
          <>
            {/* Skipped when a Google photo may replace the cover: one credit line in
                both states, so nothing below moves when the photo arrives. */}
            {!googlePhoto && (
              <p className="photo-note">
                Representative photo only: I&apos;m still sourcing this cafe&apos;s actual photo and will add it as soon as I can!
              </p>
            )}
            <p className="photo-credit">
              Representative photo: <a href={c.page} target="_blank" rel="noopener noreferrer">{c.author}</a>
              {c.license !== "Unsplash License" ? ` · ${c.license}` : " · Unsplash"}
            </p>
          </>
        );
      })() : null}
      </>)}

      <h1>{v.name}</h1>
      {v.nameJa && <p className="name-ja" lang="ja">{v.nameJa}</p>}
      <div className="badges">
        <WifiBadge v={v} />
        <PowerBadge v={v} />
        {v.laptopFriendly && <span className="badge alt">Laptop-friendly</span>}
      </div>

      <p className="lede" style={{ marginTop: 14 }}>{v.description}</p>

      <div className="facts">
        <div><span className="k">Nearest station: </span>{v.nearestStation}{v.walkMinutes != null ? ` (${v.walkMinutes} min walk)` : ""}</div>
        <div><span className="k">Wi-Fi: </span>{v.hasWifi === null ? "Not confirmed" : v.hasWifi ? (v.wifiType === "free" ? "Free" : "Paid") : "No"}</div>
        <div><span className="k">Power outlets: </span>{v.hasPower === null ? "Not confirmed" : v.hasPower ? v.powerDensity : "No"}</div>
        <div><span className="k">Hours: </span>{v.businessHours || "—"}</div>
        <div><span className="k">Address: </span>{v.address}</div>
        <div><span className="k">Typical busyness: </span>{v.typicalBusyness || "—"}</div>
      </div>

      {!access && (() => {
        const stations = v.stationSlugs.map((s) => getStation(s)).filter(Boolean) as NonNullable<ReturnType<typeof getStation>>[];
        const primary = stations.find((s) => s.name === v.nearestStation) || stations[0];
        if (!primary) return null;
        const others = stations.filter((s) => s.slug !== primary.slug);
        const lines = primary.lineNames?.length ? ` (${primary.lineNames.join(", ")})` : "";
        return (
          <p className="access" style={{ marginTop: 12 }}>
            <strong>Getting there:</strong> {primary.name}{lines} {v.walkMinutes != null ? `is about ${v.walkMinutes} minute${v.walkMinutes === 1 ? "" : "s"} away on foot.` : "is the nearest station."}
            {others.length ? ` It's also within walking distance of ${others.map((s) => s.name).join(" and ")}.` : ""}
          </p>
        );
      })()}

      {access && (
        <section className="access-detail" style={detailCard}>
          <h2 style={detailHead}>Getting there</h2>
          {(() => {
            const stations = v.stationSlugs.map((s) => getStation(s)).filter(Boolean) as NonNullable<ReturnType<typeof getStation>>[];
            const primary = stations.find((s) => s.name === v.nearestStation) || stations[0];
            const lines = primary?.lineNames?.length ? ` (${primary.lineNames.join(", ")})` : "";
            return primary ? (
              <p style={{ margin: "0 0 8px", fontWeight: 700 }}>
                {primary.name}{lines}{v.walkMinutes != null ? ` · ${v.walkMinutes} min walk` : ""}
              </p>
            ) : null;
          })()}
          <p style={{ margin: 0 }}>{access.en}</p>
          <p style={detailMeta}>
            <span style={checkMark}>✓</span> Checked {access.checked} · Sources:
            {access.sources.map((s) => (
              <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" style={srcPill}>{s.name}</a>
            ))}
          </p>
        </section>
      )}

      {menu && (
        <section className="cafe-menu-detail" style={detailCard}>
          <h2 style={detailHead}>{menu.title || "Menu"}</h2>
          {menu.note ? (
            <p style={{ fontStyle: "italic", color: "var(--muted)", fontSize: ".8rem", margin: "0 0 12px" }}>{menu.note}</p>
          ) : null}
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {menu.items.map((it, idx) => (
              <li
                key={it.en}
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  justifyContent: "space-between",
                  gap: "16px",
                  padding: "10px 0",
                  borderBottom: idx < menu.items.length - 1 ? "1px solid var(--line)" : "none",
                }}
              >
                <span>
                  {it.en}
                  {it.ja && it.ja !== it.en ? (
                    <span className="muted" style={{ display: "block", fontSize: ".82rem" }}>{it.ja}</span>
                  ) : null}
                </span>
                <span style={{ fontWeight: 700, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{it.price}</span>
              </li>
            ))}
          </ul>
          <p style={detailMeta}>
            <span style={checkMark}>✓</span> {menu.title ? "Rates" : "Menu"} from
            <a href={menu.sourceUrl} target="_blank" rel="noopener noreferrer" style={srcPill}>{menu.sourceName}</a>
            · checked {menu.checked}
          </p>
        </section>
      )}

      <FreshnessBadge date={v.lastChecked} confidence={v.confidence} />

      <CafeInstagram v={v} />

      <CafeMap v={v} city={cty.name} />

      <section className="faq">
        <h2>Frequently asked questions</h2>
        {faq.mainEntity.map((m: any) => (
          <details key={m.name}>
            <summary>{m.name}</summary>
            <p>{m.acceptedAnswer.text}</p>
          </details>
        ))}
      </section>

      {area && (
        <p style={{ marginTop: 24 }}>
          ← More <Link prefetch={false} href={`/${cty.slug}/${area.slug}`}>cafes in {area.name}</Link>
        </p>
      )}
    </div>
  );
}
