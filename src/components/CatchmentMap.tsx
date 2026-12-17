import { useEffect, useRef } from "react";
import {
  Map as MaplibreMap,
  Marker,
  NavigationControl,
  setWorkerUrl,
  type GeoJSONSource,
  type MapLayerMouseEvent,
} from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import type { ClosedPlant, PelletUnit, Taluka } from "../lib/types";

setWorkerUrl(maplibreWorkerUrl);

type Center = { lat: number; lon: number; label?: string };

type Props = {
  center: Center;
  radiusKm: number;
  talukas: (Taluka & { distanceKm?: number })[];
  pellets: (PelletUnit & { distanceKm?: number })[];
  closed: (ClosedPlant & { distanceKm?: number })[];
  sugarMillCount?: number;
  dark?: boolean;
  onPick?: (lat: number, lon: number) => void;
};

function circlePolygon(lat: number, lon: number, radiusKm: number, points = 64) {
  const coords: [number, number][] = [];
  const R = 6371;
  for (let i = 0; i <= points; i++) {
    const bearing = (i / points) * 2 * Math.PI;
    const lat1 = (lat * Math.PI) / 180;
    const lon1 = (lon * Math.PI) / 180;
    const ang = radiusKm / R;
    const lat2 = Math.asin(
      Math.sin(lat1) * Math.cos(ang) + Math.cos(lat1) * Math.sin(ang) * Math.cos(bearing)
    );
    const lon2 =
      lon1 +
      Math.atan2(
        Math.sin(bearing) * Math.sin(ang) * Math.cos(lat1),
        Math.cos(ang) - Math.sin(lat1) * Math.sin(lat2)
      );
    coords.push([(lon2 * 180) / Math.PI, (lat2 * 180) / Math.PI]);
  }
  return {
    type: "Feature" as const,
    properties: {},
    geometry: { type: "Polygon" as const, coordinates: [coords] },
  };
}

export function CatchmentMap({
  center,
  radiusKm,
  talukas,
  pellets,
  closed,
  dark = true,
  onPick,
}: Props) {
  const ref = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MaplibreMap | null>(null);
  const markersRef = useRef<Marker[]>([]);

  useEffect(() => {
    if (!ref.current || mapRef.current) return;
    const map = new MaplibreMap({
      container: ref.current,
      style: dark
        ? "https://tiles.openfreemap.org/styles/dark"
        : "https://tiles.openfreemap.org/styles/positron",
      center: [center.lon, center.lat],
      zoom: 7,
      attributionControl: false,
    });
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    map.on("click", (e: MapLayerMouseEvent) => onPick?.(e.lngLat.lat, e.lngLat.lng));
    map.on("load", () => map.resize());
    requestAnimationFrame(() => map.resize());
    mapRef.current = map;
    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, [dark]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const sync = () => {
      const circle = circlePolygon(center.lat, center.lon, radiusKm);
      const source = map.getSource("radius") as GeoJSONSource | undefined;
      if (source) source.setData(circle);
      else {
        map.addSource("radius", { type: "geojson", data: circle });
        map.addLayer({
          id: "radius-fill",
          type: "fill",
          source: "radius",
          paint: { "fill-color": "#16a34a", "fill-opacity": 0.12 },
        });
        map.addLayer({
          id: "radius-line",
          type: "line",
          source: "radius",
          paint: { "line-color": "#22c55e", "line-width": 2 },
        });
      }

      const heat = {
        type: "FeatureCollection" as const,
        features: talukas
          .filter((t) => t.lat != null && t.lon != null)
          .map((t) => ({
            type: "Feature" as const,
            properties: { surplus: t.totalSurplusT || 0, name: t.taluka },
            geometry: { type: "Point" as const, coordinates: [t.lon!, t.lat!] },
          })),
      };
      const heatSrc = map.getSource("talukas") as GeoJSONSource | undefined;
      if (heatSrc) heatSrc.setData(heat);
      else {
        map.addSource("talukas", { type: "geojson", data: heat });
        map.addLayer({
          id: "taluka-heat",
          type: "circle",
          source: "talukas",
          paint: {
            "circle-radius": [
              "interpolate",
              ["linear"],
              ["get", "surplus"],
              0,
              4,
              50000,
              10,
              250000,
              18,
            ],
            "circle-color": "#16a34a",
            "circle-opacity": 0.55,
            "circle-stroke-width": 1,
            "circle-stroke-color": "#bbf7d0",
          },
        });
      }

      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];

      const centerEl = document.createElement("div");
      centerEl.className = "h-3 w-3 rounded-full border-2 border-white bg-sky-400 shadow";
      markersRef.current.push(new Marker({ element: centerEl }).setLngLat([center.lon, center.lat]).addTo(map));

      for (const p of pellets.slice(0, 80)) {
        if (p.lat == null || p.lon == null) continue;
        const el = document.createElement("div");
        el.className = "h-2.5 w-2.5 rounded-full bg-amber-500 shadow";
        el.title = p.company || "Pellet unit";
        markersRef.current.push(new Marker({ element: el }).setLngLat([p.lon, p.lat]).addTo(map));
      }
      for (const c of closed.slice(0, 40)) {
        if (c.lat == null || c.lon == null) continue;
        const el = document.createElement("div");
        el.className = "h-2.5 w-2.5 rounded-full bg-red-600 shadow";
        el.title = c.name || "Closed plant";
        markersRef.current.push(new Marker({ element: el }).setLngLat([c.lon, c.lat]).addTo(map));
      }

      map.easeTo({ center: [center.lon, center.lat], zoom: radiusKm > 120 ? 6.2 : radiusKm > 60 ? 7 : 8 });
    };

    if (map.isStyleLoaded()) sync();
    else map.once("load", sync);
  }, [center.lat, center.lon, radiusKm, talukas, pellets, closed]);

  return <div ref={ref} className="h-full w-full rounded-xl" />;
}
