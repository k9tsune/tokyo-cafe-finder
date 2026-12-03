import type { Metadata } from "next";
import { SITE } from "@/lib/site";

// Sharing tags (Open Graph + X/Twitter) for ONE page, built from that page's own
// title, description and canonical URL.
//
// Why this exists: Next.js does not derive og:title / og:url from a page's
// title. A page that sets no `openGraph` inherits the root layout's, which is
// the HOMEPAGE's title and URL — so a shared cafe link previewed as the
// homepage on LINE, X and Facebook (Facebook even treats og:url as the page's
// identity). And a page that sets its own `openGraph` replaces the layout's
// object wholesale, which silently dropped og:image on the Japanese pages.
//
// Usage: wrap the object a page's `metadata` / `generateMetadata` returns:
//   return withSocial({ title, description, alternates: { canonical } }, "ja");
// Page-specific openGraph / twitter values still win (e.g. type: "article").

const OG_IMAGE = {
  url: "/og.png",
  width: 1200,
  height: 630,
  alt: `${SITE.name} — cafes with Wi-Fi & power outlets`,
};

function plainTitle(t: Metadata["title"]): string | undefined {
  if (!t) return undefined;
  if (typeof t === "string") return t;
  if ("absolute" in t && t.absolute) return t.absolute;
  if ("default" in t && t.default) return t.default;
  return undefined;
}

function canonicalUrl(meta: Metadata): string | undefined {
  const c = meta.alternates?.canonical;
  if (!c) return undefined;
  if (typeof c === "string") return c;
  if (c instanceof URL) return c.toString();
  return c.url ? c.url.toString() : undefined;
}

export function withSocial(meta: Metadata, locale: "en" | "ja" = "en"): Metadata {
  const title = plainTitle(meta.title);
  const description = meta.description ?? undefined;
  const url = canonicalUrl(meta);
  return {
    ...meta,
    openGraph: {
      siteName: SITE.name,
      type: "website",
      locale: locale === "ja" ? "ja_JP" : "en_US",
      ...(url ? { url } : {}),
      ...(title ? { title } : {}),
      ...(description ? { description } : {}),
      images: [OG_IMAGE],
      ...(meta.openGraph ?? {}),
    } as Metadata["openGraph"],
    twitter: {
      card: "summary_large_image",
      ...(title ? { title } : {}),
      ...(description ? { description } : {}),
      images: [OG_IMAGE.url],
      ...(meta.twitter ?? {}),
    } as Metadata["twitter"],
  };
}
