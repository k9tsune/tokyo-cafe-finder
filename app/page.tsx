import type { Metadata } from "next";
import HomeSearch from "@/components/HomeSearch";
import NearMeButton from "@/components/NearMeButton";
import CitySections from "@/components/CitySections";
import { getAllDestinations, getAllVenues } from "@/lib/db";
import { cityList } from "@/lib/home";
import { SITE } from "@/lib/site";
import { withSocial } from "@/lib/social";

// The central Japan page. Tokyo SEO note: Tokyo search traffic lands on ward,
// station and cafe pages, not here (2 search clicks in 3 months), and this page
// keeps every Tokyo link the old Tokyo homepage had (see CitySections). Tokyo
// pages themselves — URLs, titles, headings — are untouched.
export function generateMetadata(): Metadata {
  const n = getAllVenues().length;
  return withSocial({
    title: { absolute: `${SITE.name} — Cafes with Wi-Fi & power outlets in Japan` },
    description: `${n} cafes with Wi-Fi and power outlets in ${cityList("en")}, each one dated so you know it's current. Search a station, or find what's nearest right now.`,
    alternates: { canonical: "/", languages: { en: "/", ja: "/ja", "x-default": "/" } },
  }, "en");
}

export default function HomePage() {
  const destinations = getAllDestinations();

  return (
    <div>
      <section className="hero">
        <h1>Cafes with <span className="nowrap">Wi-Fi</span> &amp; power outlets in Japan</h1>
        <p className="lede">
          Laptop-friendly cafes in {cityList("en")}. Every listing is dated so you know it&apos;s
          current. Search a station, or find what&apos;s nearest right now.
        </p>

        <HomeSearch destinations={destinations} />
        <div className="hero-actions">
          <NearMeButton charge />
          <NearMeButton />
        </div>
      </section>

      <CitySections />

      <h2>About {SITE.name}</h2>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "24px",
          alignItems: "flex-start",
          marginTop: "4px",
        }}
      >
        <figure style={{ margin: 0, flex: "none", width: "min(220px, 46vw)" }}>
          <img
            src="/about.jpg"
            alt="The site's author working from a cafe"
            width={800}
            height={1200}
            loading="lazy"
            style={{
              width: "100%",
              height: "auto",
              display: "block",
              borderRadius: "var(--radius)",
              border: "1px solid var(--line)",
              boxShadow: "var(--shadow)",
            }}
          />
          <figcaption
            style={{
              marginTop: "8px",
              fontSize: ".8rem",
              color: "var(--muted)",
              fontStyle: "italic",
              textAlign: "center",
              lineHeight: 1.4,
            }}
          >
            at the infamous train-track cafe in Vietnam
          </figcaption>
        </figure>
        <div style={{ flex: 1, minWidth: "260px" }}>
          <p className="about-blurb" style={{ marginTop: 0 }}>
            An independent guide to working from cafes in Japan. As a freelance worker in Tokyo, I
            always found it frustrating to find places to work, so I made this site to help myself and
            anyone with the same problem. Each listing checks three things: is there Wi-Fi, are there
            outlets, and can you use a laptop there. The site also re-checks listings regularly to make
            sure the information stays up-to-date.
          </p>
          <p
            style={{
              margin: "16px 0 0",
              padding: "12px 16px",
              background: "var(--accent-soft)",
              border: "1px solid color-mix(in srgb, var(--accent) 32%, transparent)",
              borderRadius: "var(--radius-sm)",
              fontSize: ".9rem",
              lineHeight: 1.6,
              color: "var(--fg)",
              maxWidth: "66ch",
            }}
          >
            <strong style={{ color: "var(--accent-strong)" }}>A quick safety tip:</strong> public cafe
            Wi-Fi is convenient, but it&apos;s usually open and shared, so it&apos;s worth using a VPN to
            keep your browsing private — especially for logins, banking, or anything work-related.
          </p>
        </div>
      </div>
    </div>
  );
}
