"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Destination } from "@/lib/db";
import { getCity } from "@/lib/cities";
import { t, localePath, type Locale } from "@/lib/i18n";

// Search bar: type a station or area, pick a suggestion, and NAVIGATE to that
// real landing page (never a JS-only in-page filter). This is what makes the
// Dengen-style search flow also SEO/GEO-friendly — every result is a URL.
//
// Every suggestion names its city: Tokyo and Osaka share ward names (Chuo,
// Kita) and have look-alike station names (Osaki / Osaka).
export default function SearchBar({
  destinations,
  need,
  late,
  locale = "en",
}: {
  destinations: Destination[];
  need?: string;
  late?: boolean;
  locale?: Locale;
}) {
  const router = useRouter();
  const tr = t(locale).search;
  const ja = locale === "ja";
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  // Close the list on a tap or click anywhere outside the search bar.
  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (formRef.current && !formRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const matches = useMemo(() => {
    const raw = q.trim();
    const query = raw.toLowerCase();
    if (!query) return [];
    // Prefix match: show names (or a word within the name) that START with what
    // was typed, ranked so whole-name matches come first. This makes typing
    // "Shi" suggest "Shinjuku", not "Nishiarai". Japanese names have no spaces,
    // so they also match anywhere ("大阪" finds 新大阪駅).
    const scored: Array<{ d: Destination; rank: number }> = [];
    for (const d of destinations) {
      const name = d.name.toLowerCase();
      let rank: number;
      if (name.startsWith(query) || d.nameJa.startsWith(raw)) rank = 0;
      else if (name.split(/[\s\-–—/]+/).some((w) => w.startsWith(query)) || d.nameJa.includes(raw)) rank = 1;
      else continue;
      // A city itself ("Osaka") comes before the places in it.
      scored.push({ d, rank: d.type === "city" ? rank - 0.5 : rank });
    }
    scored.sort((a, b) => a.rank - b.rank || a.d.name.localeCompare(b.d.name));
    return scored.slice(0, 8).map((s) => s.d);
  }, [q, destinations]);

  function cityLabel(slug: Destination["city"]): string {
    const c = getCity(slug);
    if (!c) return "";
    return ja ? c.nameJa : c.name;
  }

  function go(href: string) {
    // carry the search add-ons through to the results page's filter
    const params = new URLSearchParams();
    params.set("need", need || "both");
    if (late) params.set("late", "1");
    router.push(`${localePath(href, locale)}?${params.toString()}`);
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (matches[0]) go(matches[0].href);
  }

  return (
    <form ref={formRef} className="searchbar" onSubmit={onSubmit} role="search" autoComplete="off">
      <input
        type="text"
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
        placeholder={tr.placeholder}
        aria-label={tr.placeholder}
      />
      <button type="submit">{tr.button}</button>
      {open && matches.length > 0 && (
        <ul className="suggestions">
          {matches.map((m) => (
            <li key={`${m.type}-${m.slug}`}>
              <button type="button" onClick={() => go(m.href)}>
                <span className="sugg-name">{ja ? m.nameJa : m.name}</span>
                <span className="sugg-meta">
                  {m.type !== "city" && <span className="sugg-city">{cityLabel(m.city)}</span>}
                  <span className="tag">{tr.types[m.type]}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
