import Link from "next/link";
import type { Venue } from "@/lib/types";
import CafeCard from "./CafeCard";
import ComparisonTable from "./ComparisonTable";
import { assignCovers } from "@/lib/cafe-image";
import { JsonLd, faqJsonLd, breadcrumbJsonLd } from "@/lib/schema-org";
import { t, localePath, type Locale } from "@/lib/i18n";
import type { WardLink } from "@/lib/hubs";

// Shared renderer for the feature hub pages (free-wifi / outlets / both / late).
// These are the pages that map to what people actually type into Google and
// AI search, so each gets its own H1, intro, list, table and FAQ. Locale-aware
// so /ja gets Japanese chrome and links through to Japanese cafe pages.
const UI = {
  en: {
    count: (n: number) => `${n} cafe${n === 1 ? "" : "s"}`,
    top: (shown: number, total: number) => `The ${shown} best cafes for working, out of ${total}. Every one is listed by ward below.`,
    glance: "At a glance",
    byWard: (total: number) => `All ${total} by ward`,
    wardCount: (n: number) => `${n} cafe${n === 1 ? "" : "s"}`,
  },
  ja: {
    count: (n: number) => `${n}件のカフェ`,
    top: (shown: number, total: number) => `${total}件のうち、作業しやすい上位${shown}件を表示しています。すべてのお店は下のエリア別一覧でご覧いただけます。`,
    glance: "一覧",
    byWard: (total: number) => `エリア別にすべて見る（${total}件）`,
    wardCount: (n: number) => `${n}件`,
  },
};

export default function FeatureHubPage({
  slug, h1, intro, venues, faq, locale = "en", parent, city, cityLabel, limit, wards,
}: {
  slug: string;
  /** City slug this hub belongs to — the breadcrumb and URLs hang off it. */
  city: string;
  /** The city's name in this locale, for the breadcrumb label. */
  cityLabel: string;
  h1: string;
  intro: string;
  venues: Venue[];
  faq: { q: string; a: string }[];
  locale?: Locale;
  // Optional extra crumb between the city and this page — used by the
  // ward x feature pages so the ward stays in the breadcrumb trail.
  parent?: { name: string; url: string };
  // City-wide pages only: show the first `limit` venues (pass them best-first)
  // and link to each ward's full list, so the page stays small (see lib/hubs.ts).
  limit?: number;
  wards?: WardLink[];
}) {
  const d = t(locale);
  const ui = UI[locale] ?? UI.en;
  const home = localePath("/", locale);
  const cityHome = localePath(`/${city}`, locale);
  const here = `${cityHome}/${slug}`;
  const shown = limit && venues.length > limit ? venues.slice(0, limit) : venues;

  return (
    <div>
      <JsonLd data={breadcrumbJsonLd([
        { name: d.page.common.home, url: home },
        { name: cityLabel, url: cityHome },
        ...(parent ? [parent] : []),
        { name: h1, url: here },
      ])} />
      <JsonLd data={faqJsonLd(faq)} />

      <p className="breadcrumb">
        <Link prefetch={false} href={home}>{d.page.common.home}</Link> / <Link prefetch={false} href={cityHome}>{cityLabel}</Link>
        {parent && <> / <Link prefetch={false} href={parent.url}>{parent.name}</Link></>} / {h1}
      </p>
      <h1>{h1}</h1>
      <p className="lede">{intro}</p>

      <p className="count">{shown.length < venues.length ? ui.top(shown.length, venues.length) : ui.count(venues.length)}</p>
      <div className="cafe-list">
        {(() => {
          const covers = assignCovers(shown);
          return shown.map((v, i) => <CafeCard key={v.id} v={v} cover={covers[i]} locale={locale} />);
        })()}
      </div>

      {wards && wards.length > 0 && (
        <>
          <h2>{ui.byWard(venues.length)}</h2>
          <div className="card-grid">
            {wards.map((w) => (
              <Link key={w.slug} href={w.url} prefetch={false}>
                <strong>{w.name}</strong>
                <div className="muted" style={{ fontSize: ".82rem" }}>{ui.wardCount(w.count)}</div>
              </Link>
            ))}
          </div>
        </>
      )}

      <h2>{ui.glance}</h2>
      <ComparisonTable venues={shown} caption={h1} />

      <section className="faq">
        <h2>{d.page.guides.faqHeading}</h2>
        {faq.map((f) => (
          <details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>
        ))}
      </section>
    </div>
  );
}
