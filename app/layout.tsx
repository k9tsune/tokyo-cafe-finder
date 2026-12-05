import type { Metadata } from "next";
import { preload } from "react-dom";
import Script from "next/script";
import HeaderInner from "@/components/HeaderInner";
import SiteFooter from "@/components/SiteFooter";
import ExploreMap from "@/components/ExploreMap";
import { SITE } from "@/lib/site";
import { getPopulatedCities } from "@/lib/db";
import { getCity } from "@/lib/cities";
import "./globals.css";
// Self-hosted (no external request): Baloo 2 for the wordmark, Rubik for the UI.
import "@fontsource-variable/baloo-2";
import "@fontsource-variable/rubik";

// Cloudflare Web Analytics: cookieless, privacy-friendly, lightweight. The beacon
// token is public by design (it ships in the page HTML), so it's fine to keep here
// as the default; an env var can still override it. Only sent in production builds,
// so local `npm run dev` doesn't pollute the stats.
const CF_BEACON_TOKEN =
  process.env.NEXT_PUBLIC_CF_BEACON_TOKEN || "5d2eb2ce22434e38b4275d86ee532ad6";

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: {
    default: `${SITE.name} — Cafes with Wi-Fi & Power Outlets`,
    template: `%s · ${SITE.name}`,
  },
  description: SITE.tagline,
  openGraph: {
    siteName: SITE.name,
    type: "website",
    title: `${SITE.name} — Cafes with Wi-Fi & Power Outlets`,
    description: SITE.shareDescription,
    // No `url` here on purpose: a page without its own og:url would otherwise
    // claim to BE the homepage. Every real page sets its own via withSocial().
    images: [{ url: "/og.png", width: 1200, height: 630, alt: `${SITE.name} — cafes with Wi-Fi & power outlets` }],
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE.name} — Cafes with Wi-Fi & Power Outlets`,
    description: SITE.shareDescription,
    images: ["/og.png"],
  },
  robots: { index: true, follow: true },
  icons: { icon: "/favicon.svg", apple: "/favicon.svg" },
};

// Header + footer links to each city hub. Only populated cities, so a city that
// is in the registry but has no data yet never gets a link to a page that
// doesn't exist — and a newly launched city appears in the menu automatically.
const footerCities = getPopulatedCities().map((slug) => {
  const c = getCity(slug)!;
  return { slug: c.slug, name: c.name, nameJa: c.nameJa };
});

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // The header skyline is applied as a CSS mask, so the browser would otherwise
  // only discover it after the stylesheet parses — on slow connections that late
  // fetch is the page's Largest Contentful Paint (LCP). Preloading it here makes
  // the browser fetch it in parallel with the CSS, cutting the P90/P99 LCP tail.
  preload("/skyline.svg", { as: "image", fetchPriority: "high", type: "image/svg+xml" });

  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Script id="theme-init" strategy="beforeInteractive">
          {`try{var t=localStorage.getItem('wc-theme');if(t==='dark'||t==='light')document.documentElement.setAttribute('data-theme',t);}catch(e){}try{var p=location.pathname;if(p==='/ja'||p.indexOf('/ja/')===0)document.documentElement.lang='ja';}catch(e){}try{var m=location.search.match(/[?&]btn=(pill|meal|ticket|soft)(?:&|$)/);var b=m?m[1]:localStorage.getItem('wc-btn-test');if(m)localStorage.setItem('wc-btn-test',m[1]);if(b&&b!=='pill')document.documentElement.setAttribute('data-btn',b);}catch(e){}`}
        </Script>
        {/* BUTTON STYLE TEST (test branch only): switch styles on any page. */}
        <nav className="btn-test-bar" aria-label="Button style test">
          <span>Buttons:</span>
          <a className="bt-pill" href="?btn=pill">Now</a>
          <a className="bt-meal" href="?btn=meal">2 Meal ticket</a>
          <a className="bt-ticket" href="?btn=ticket">3 Train ticket</a>
          <a className="bt-soft" href="?btn=soft">5 Soft square</a>
        </nav>
        <header className="site-header">
          {/* Decorative Tokyo skyline behind the wordmark and nav. Scales to the
              header height so the tallest towers are never cut; recolours via a
              masked coral gradient. Purely decorative. */}
          <div className="header-skyline" aria-hidden="true" />
          <HeaderInner cities={footerCities} />
        </header>
        <main className="container">{children}</main>
        <ExploreMap />
        <SiteFooter cities={footerCities} />
        {CF_BEACON_TOKEN && process.env.NODE_ENV === "production" && (
          <Script
            src="https://static.cloudflareinsights.com/beacon.min.js"
            strategy="afterInteractive"
            data-cf-beacon={`{"token": "${CF_BEACON_TOKEN}"}`}
          />
        )}
      </body>
    </html>
  );
}
