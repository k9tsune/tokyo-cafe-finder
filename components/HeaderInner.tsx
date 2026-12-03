"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import ThemeToggle from "./ThemeToggle";
import { t, stripLocale, localePath } from "@/lib/i18n";
import { SITE } from "@/lib/site";

// Header contents (brand + nav + theme toggle + language switch), made
// locale-aware from the pathname so /ja pages get Japanese labels and links to
// their Japanese equivalents. Also keeps <html lang> in sync for a11y/SEO.
type CityLink = { slug: string; name: string; nameJa: string };

// Tokyo's map has always lived at /map — keep that URL (and its search
// history); every other city's map is /<city>/map.
const cityMapPath = (slug: string) => (slug === "tokyo" ? "/map" : `/${slug}/map`);

export default function HeaderInner({ cities = [] }: { cities?: CityLink[] }) {
  const pathname = usePathname() || "/";
  const { locale, path } = stripLocale(pathname);
  const d = t(locale);
  const other = locale === "ja" ? "en" : "ja";
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    document.documentElement.lang = locale === "ja" ? "ja" : "en";
  }, [locale]);

  // City dropdowns are plain <details> (work without JS, links stay in the HTML
  // for crawlers). The script only tidies up: close them after navigating (the
  // header stays mounted between pages), on a click outside, and on Escape.
  const closeAll = (except?: Element) => {
    navRef.current?.querySelectorAll("details[open]").forEach((el) => {
      if (el !== except) el.removeAttribute("open");
    });
  };
  useEffect(() => {
    closeAll();
  }, [pathname]);
  useEffect(() => {
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) closeAll();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAll();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown, { passive: true });
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div className="site-header-inner">
      <Link prefetch={false} href={localePath("/", locale)} className="brand" aria-label={`${SITE.name} — home`}>
        {/* Baloo 2 text wordmark: coral cup + coral "Working" + themed "Cafes".
            Cup viewBox matches the favicon so the CSS height/nudge aligns it to the W. */}
        <svg className="brand-mark" viewBox="2.0 3.4 16 16" aria-hidden="true" focusable="false" fill="none">
          <path fill="currentColor" fillRule="evenodd" clipRule="evenodd" d="M3.0 7.2H13.8C13.6 12 12.6 16.0 8.4 16.0C4.2 16.0 3.2 12 3.0 7.2ZM9.6 8.0 5.9 13.0H8.3L7.2 15.4 11.1 10.5H8.6L9.6 8.0Z" />
          <path fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" d="M13.7 8.9C16.4 8.7 16.4 12.6 13.7 12.5" />
        </svg>
        <span className="brand-text"><span className="brand-w">Working</span><span className="brand-accent">Cafes</span></span>
      </Link>
      {/* The theme toggle sits with the brand (top-right on mobile; end of the
          row on desktop). Two pill groups: a dropdown per city (Areas, then Map —
          from the populated city list, so a new city appears automatically), then
          Guides / language. Inline on desktop; one row per group on mobile. */}
      <nav ref={navRef}>
        <span className="nav-primary">
          {cities.map((c) => (
            <details
              className="nav-city"
              key={c.slug}
              onToggle={(e) => {
                if (e.currentTarget.open) closeAll(e.currentTarget);
              }}
            >
              <summary>
                {locale === "ja" ? c.nameJa : c.name}
                <span className="nav-caret" aria-hidden="true" />
              </summary>
              <span className="nav-menu" onClick={() => closeAll()}>
                <Link prefetch={false} href={localePath(`/${c.slug}`, locale)}>{d.nav.areas}</Link>
                <Link prefetch={false} href={localePath(cityMapPath(c.slug), locale)}>{d.nav.map}</Link>
              </span>
            </details>
          ))}
        </span>
        <span className="nav-secondary">
          <Link prefetch={false} href={localePath("/guides", locale)}>{d.footer.guides}</Link>
          <Link prefetch={false} className="lang-switch" href={localePath(path, other)} hrefLang={other} aria-label={d.otherLangName}>
            {d.otherLangName}
          </Link>
        </span>
      </nav>
      <ThemeToggle />
    </div>
  );
}
