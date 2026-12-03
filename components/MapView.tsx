"use client";

import { t, localePath, type Locale } from "@/lib/i18n";
import { useEffect, useRef } from "react";
import "maplibre-gl/dist/maplibre-gl.css";

export type MapPoint = {
  slug: string;
  name: string;
  lat: number;
  lng: number;
  wifi: boolean;
  power: boolean;
  hours?: string;
};

// Basemap: OpenFreeMap (OSM data). Free with no API key, no account and no
// view limit, so the map has no metered cost. (CARTO's keyless tiles were used
// before; CARTO now stamps "API KEY REQUIRED" on every tile without a key.)
// Attribution comes from the style itself and is shown by MapLibre.
const BASEMAP_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";

// Backup if OpenFreeMap can't be reached: standard OSM raster tiles. Only used
// when the style fails to load, so it stays well inside OSM's tile policy.
const FALLBACK_STYLE = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      maxzoom: 19,
      attribution: "© OpenStreetMap contributors",
    },
  },
  layers: [{ id: "osm", type: "raster", source: "osm" }],
};

// Place labels in the page's language: English pages get English names (falling
// back to the romanised or local name), Japanese pages get Japanese names. Only
// layers whose label uses a name are changed — road numbers etc. stay as-is.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function localizeLabels(style: any, locale: Locale) {
  const field =
    locale === "ja"
      ? ["coalesce", ["get", "name:ja"], ["get", "name"]]
      : ["coalesce", ["get", "name:en"], ["get", "name_en"], ["get", "name:latin"], ["get", "name"]];
  for (const layer of style.layers || []) {
    const tf = layer.type === "symbol" && layer.layout ? layer.layout["text-field"] : undefined;
    if (tf && /name/.test(JSON.stringify(tf))) layer.layout["text-field"] = field;
  }
  return style;
}

// Fetch the style ourselves (so labels are localised before the first paint)
// with a timeout; on any failure use the OSM raster backup.
async function loadBasemap(locale: Locale) {
  try {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 6000);
    const res = await fetch(BASEMAP_STYLE_URL, { signal: ctrl.signal });
    window.clearTimeout(timer);
    if (!res.ok) throw new Error(`style ${res.status}`);
    return localizeLabels(await res.json(), locale);
  } catch {
    return FALLBACK_STYLE;
  }
}

// Interactive map. Pins colored by amenity: green = Wi-Fi + outlets,
// amber = outlets, blue = Wi-Fi.
export default function MapView({
  points,
  center,
  zoom,
  locale = "en",
  label,
}: {
  points: MapPoint[];
  center?: [number, number];
  zoom?: number;
  locale?: Locale;
  /** Accessible name for the map; defaults to the original Tokyo wording. */
  label?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const geoRef = useRef<any>(null);
  const centerKey = center ? `${center[0]},${center[1]}` : "";
  const tr = t(locale).search;
  const cd = t(locale).card;
  const mm = t(locale).map;

  useEffect(() => {
    let cancelled = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let map: any;
    (async () => {
      const [mod, style] = await Promise.all([import("maplibre-gl"), loadBasemap(locale)]);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const maplibregl: any = (mod as any).default || mod;
      if (cancelled || !ref.current) return;
      // Serve MapLibre's tile worker from our own site (copied there at build
      // time by scripts/copy-maplibre-worker.mjs). Without this, bundling breaks
      // the worker's own URL and vector maps render blank.
      maplibregl.setWorkerUrl(`/maplibre/${maplibregl.getVersion()}/maplibre-gl-worker.mjs`);

      map = new maplibregl.Map({
        container: ref.current,
        style,
        center: center || [139.7671, 35.68],
        zoom: zoom ?? 10.4,
      });
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
      const geolocate = new maplibregl.GeolocateControl({
        trackUserLocation: false,
        positionOptions: { enableHighAccuracy: true },
      });
      map.addControl(geolocate, "top-right");
      geoRef.current = geolocate;

      for (const p of points) {
        const el = document.createElement("div");
        const kind = p.wifi && p.power ? "both" : p.power ? "power" : p.wifi ? "wifi" : "none";
        el.className = `map-marker ${kind}`;
        const safeName = p.name.replace(/[<>&]/g, "");
        const status = p.wifi && p.power ? tr.needBoth : p.power ? tr.needOutlets : p.wifi ? tr.needWifi : "—";
        const hoursLine = p.hours ? `<span class="pop-hours">🕒 ${p.hours.replace(/[<>&]/g, "")}</span><br>` : "";
        const cafeHref = localePath(`/cafe/${p.slug}`, locale);
        const popup = new maplibregl.Popup({ offset: 16, closeButton: false }).setHTML(
          `<strong>${safeName}</strong><br><span class="pop-status">${status}</span><br>${hoursLine}` +
            `<a href="${cafeHref}">${cd.details}</a> · <a href="${cafeHref}#directions">${cd.directions}</a>`
        );
        // On touch, opening the popup can leave a link focused, showing a focus
        // ring around "Details". Drop that focus so nothing looks pre-selected.
        popup.on("open", () => {
          window.setTimeout(() => {
            const a = document.activeElement as HTMLElement | null;
            if (a && a.closest(".maplibregl-popup-content") && typeof a.blur === "function") a.blur();
          }, 0);
        });
        new maplibregl.Marker({ element: el }).setLngLat([p.lng, p.lat]).setPopup(popup).addTo(map);
      }
    })();

    return () => {
      cancelled = true;
      if (map) map.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, centerKey, zoom]);

  return (
    <div className="mapview-wrap">
      <button
        type="button"
        className="map-nearme"
        onClick={() => geoRef.current && geoRef.current.trigger()}
      >
        <img className="wc-icon" src="/icons/pin.png" alt="" aria-hidden="true" /> {mm.nearMe}
      </button>
      <div
        ref={ref}
        className="mapview"
        aria-label={label ?? (locale === "ja" ? "東京のWi-Fi・電源のあるカフェの地図" : "Map of Tokyo cafes with Wi-Fi and power outlets")}
      />
    </div>
  );
}
