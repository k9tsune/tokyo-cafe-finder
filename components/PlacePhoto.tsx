"use client";

import { useEffect, useState, type ReactNode } from "react";

// Swaps a cafe page's free cover for a live Google Places photo, with the
// photographer's credit and a Google Maps link (both required by Google).
//
// `children` is the free cover plus its own credit, rendered on the server. It
// stays on screen unless a Google photo actually loads, so the page never shows
// a broken image and a quota-limited day looks exactly like photos being off.
// One request per page view; see app/api/place-photo/route.ts.

type Live = { photoUri: string; author: { name: string; uri?: string } | null; mapsUri: string };

export default function PlacePhoto({
  slug,
  alt,
  locale = "en",
  children,
}: {
  slug: string;
  alt: string;
  locale?: "en" | "ja";
  children: ReactNode;
}) {
  const [live, setLive] = useState<Live | null>(null);

  useEffect(() => {
    // Automated browsers don't need a billed photo.
    if (typeof navigator !== "undefined" && navigator.webdriver) return;
    let cancelled = false;
    const ctrl = new AbortController();
    fetch(`/api/place-photo?slug=${encodeURIComponent(slug)}&w=1000&format=json`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Partial<Live> | null) => {
        if (cancelled || !d || typeof d.photoUri !== "string" || typeof d.mapsUri !== "string") return;
        // Only swap once the image has loaded, so a failed load keeps the free cover.
        const img = new Image();
        img.onload = () => {
          if (!cancelled) setLive(d as Live);
        };
        img.src = d.photoUri;
      })
      .catch(() => {
        /* keep the free cover */
      });
    return () => {
      cancelled = true;
      ctrl.abort();
    };
  }, [slug]);

  if (!live) return <>{children}</>;

  const a = live.author;
  return (
    <>
      <div className="cover cover-tall">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={live.photoUri} alt={alt} width={1000} height={600} decoding="async" />
      </div>
      <p className="photo-credit">
        {locale === "ja" ? "写真：" : "Photo: "}
        {a ? (
          <>
            {a.uri ? (
              <a href={a.uri} target="_blank" rel="noopener noreferrer">{a.name}</a>
            ) : (
              a.name
            )}
            {" · "}
          </>
        ) : null}
        {/* Google's text attribution: "Google Maps", unmodified, untranslated, one line. */}
        <a className="gmaps-attrib" href={live.mapsUri} target="_blank" rel="noopener noreferrer">Google Maps</a>
      </p>
    </>
  );
}
