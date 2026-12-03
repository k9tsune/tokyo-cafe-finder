"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { t, stripLocale, localePath } from "@/lib/i18n";
import { SITE } from "@/lib/site";

type FooterCity = { slug: string; name: string; nameJa: string };

// Locale-aware footer. Guides link to the current locale; the About/Contact/
// Privacy/Credits pages are shared (English) for now, so they stay at the root.
// `cities` (populated cities only, passed from the root layout) gives every page
// a link to each city hub, so a new city is never an orphan.
export default function SiteFooter({ cities = [] }: { cities?: FooterCity[] }) {
  const pathname = usePathname() || "/";
  const { locale } = stripLocale(pathname);
  const f = t(locale).footer;
  return (
    <footer className="site-footer">
      <p>{SITE.name} — {f.tagline}</p>
      <p className="attrib">{f.attrib}</p>
      {cities.length > 1 && (
        <nav aria-label={locale === "ja" ? "都市" : "Cities"}>
          {cities.map((c) => (
            <Link key={c.slug} href={localePath(`/${c.slug}`, locale)} prefetch={false}>
              {locale === "ja" ? `${c.nameJa}のカフェ` : `${c.name} cafes`}
            </Link>
          ))}
        </nav>
      )}
      <nav>
        <Link prefetch={false} href={localePath("/guides", locale)}>{f.guides}</Link>
        <Link prefetch={false} href={localePath("/about", locale)}>{f.about}</Link>
        <Link prefetch={false} href={localePath("/contact", locale)}>{f.contact}</Link>
        <Link prefetch={false} href={localePath("/credits", locale)}>{f.credits}</Link>
        <Link prefetch={false} href={localePath("/privacy", locale)}>{f.privacy}</Link>
      </nav>
    </footer>
  );
}
