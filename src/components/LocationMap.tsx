import { useEffect, useRef, useState } from "react";
import {
  Map as MaplibreMap,
  Marker,
  NavigationControl,
  setWorkerUrl,
  type GeoJSONSource,
  type MapLayerMouseEvent,
} from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import { styleForBasemap, type BasemapId } from "../lib/basemaps";
import { pointsBounds, renderSurplusHeat } from "../lib/biomassHeat";
import { fitCatchment } from "../lib/mapCamera";
import type { ClosedPlant, PelletUnit, Taluka } from "../lib/types";
import { MapFallback, canUseWebGL } from "./MapFallback";

export type MapMarker = { lat: number; lon: number; label: string; weight?: number };

setWorkerUrl(maplibreWorkerUrl);

type Center = { lat: number; lon: number; label?: string };

type Props = {
  center: Center;
  radiusKm: number;
  talukas: (Taluka & { distanceKm?: number })[];
  napierTalukas?: (Taluka & { distanceKm?: number })[];
  pellets: (PelletUnit & { distanceKm?: number })[];
  closed: (ClosedPlant & { distanceKm?: number })[];
  plants?: MapMarker[];
  demand?: MapMarker[];
  showBhuvan?: boolean;
  bhuvanLayer?: string;
  basemap?: BasemapId;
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

/** Same-origin Bhuvan WMS proxy (avoids browser CORS on NRSC). */
function bhuvanTileUrl(layer: string) {
  return `/api/bhuvan?action=proxy&layer=${encodeURIComponent(layer)}&bbox={bbox-epsg-3857}`;
}

function centerPin() {
  const el = document.createElement("div");
  el.style.width = "22px";
  el.style.height = "30px";
  el.innerHTML =
    '<svg viewBox="0 0 24 32" width="22" height="30" aria-hidden="true"><path d="M12 1C6.5 1 2 5.4 2 10.8 2 18.2 12 31 12 31s10-12.8 10-20.2C22 5.4 17.5 1 12 1z" fill="#dc2626" stroke="#fff" stroke-width="1.6"/><circle cx="12" cy="11" r="3.4" fill="#fff"/></svg>';
  return el;
}

export function LocationMap({
  center,
  radiusKm,
  talukas,
  napierTalukas = [],
  pellets,
  closed,
  plants = [],
  demand = [],
  showBhuvan = false,
  bhuvanLayer = "basemap:MH_LULC",
  basemap = "streets",
  onPick,
}: Props) {
  const ref = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MaplibreMap | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const onPickRef = useRef(onPick);
  const syncRef = useRef<() => void>(() => {});
  const fittedKey = useRef("");
  const userMoved = useRef(false);
  const programmatic = useRef(false);
  const [unsupported, setUnsupported] = useState(() => !canUseWebGL());
  useEffect(() => {
    onPickRef.current = onPick;
  }, [onPick]);

  useEffect(() => {
    if (unsupported || !ref.current) return;
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }
    let map: MaplibreMap;
    try {
      map = new MaplibreMap({
        container: ref.current,
        style: styleForBasemap(basemap),
        center: [center.lon, center.lat],
        zoom: 7,
        attributionControl: false,
      });
    } catch {
      setUnsupported(true);
      return;
    }
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    map.on("click", (e: MapLayerMouseEvent) => onPickRef.current?.(e.lngLat.lat, e.lngLat.lng));
    map.on("movestart", (e) => {
      if (!programmatic.current && (e as { originalEvent?: unknown }).originalEvent) userMoved.current = true;
    });
    map.on("load", () => {
      map.resize();
      syncRef.current();
    });
    // Soft errors (tile blips) must not blank the whole map
    map.on("error", (e) => {
      const msg = String((e as { error?: { message?: string } }).error?.message || "");
      if (/webgl|context lost|failed to initialize/i.test(msg)) setUnsupported(true);
    });
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            map.resize();
            if (!userMoved.current) syncRef.current();
          })
        : null;
    ro?.observe(ref.current);
    requestAnimationFrame(() => map.resize());
    mapRef.current = map;
    fittedKey.current = "";
    userMoved.current = false;
    return () => {
      ro?.disconnect();
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
    // remount when basemap changes (streets ↔ satellite)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basemap, unsupported]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const sync = () => {
      if (!map.getSource("radius") && !map.isStyleLoaded()) return;
      const circle = circlePolygon(center.lat, center.lon, radiusKm);
      const radiusSrc = map.getSource("radius") as GeoJSONSource | undefined;
      if (radiusSrc) radiusSrc.setData(circle);
      else {
        map.addSource("radius", { type: "geojson", data: circle });
        map.addLayer({
          id: "radius-fill",
          type: "fill",
          source: "radius",
          paint: { "fill-color": "#16a34a", "fill-opacity": 0.08 },
        });
        map.addLayer({
          id: "radius-line",
          type: "line",
          source: "radius",
          paint: { "line-color": "#14532d", "line-width": 2.5 },
        });
      }

      // Bhuvan LULC WMS overlay (proxied)
      const bhuvanId = "bhuvan-lulc";
      if (map.getLayer("bhuvan-raster")) map.removeLayer("bhuvan-raster");
      if (map.getSource(bhuvanId)) map.removeSource(bhuvanId);
      if (showBhuvan) {
        map.addSource(bhuvanId, {
          type: "raster",
          tiles: [bhuvanTileUrl(bhuvanLayer)],
          tileSize: 256,
          attribution: "ISRO Bhuvan",
        });
        const before = map.getLayer("radius-fill") ? "radius-fill" : undefined;
        map.addLayer(
          {
            id: "bhuvan-raster",
            type: "raster",
            source: bhuvanId,
            paint: { "raster-opacity": 0.5 },
          },
          before
        );
      }

      // Canopy surplus heat (canvas → image overlay)
      const heatPoints = talukas
        .filter((t) => t.lat != null && t.lon != null && (t.totalSurplusT || 0) > 0)
        .map((t) => ({
          lat: t.lat!,
          lon: t.lon!,
          surplusKtpa: (t.totalSurplusT || 0) / 1000,
        }));
      if (heatPoints.length) {
        const bounds = pointsBounds(heatPoints, 0.35);
        const heat = renderSurplusHeat(heatPoints, bounds, {
          size: 384,
          clipCircle: { lat: center.lat, lon: center.lon, radiusKm },
        });
        if (heat.url) {
          const coords: [[number, number], [number, number], [number, number], [number, number]] = [
            [heat.west, heat.north],
            [heat.east, heat.north],
            [heat.east, heat.south],
            [heat.west, heat.south],
          ];
          const heatSrc = map.getSource("surplus-heat") as GeoJSONSource | undefined;
          // image source
          if (map.getSource("surplus-heat-img")) {
            const src = map.getSource("surplus-heat-img") as unknown as {
              updateImage: (o: { url: string }) => void;
              setCoordinates: (c: typeof coords) => void;
            };
            src.updateImage({ url: heat.url });
            src.setCoordinates(coords);
          } else {
            map.addSource("surplus-heat-img", {
              type: "image",
              url: heat.url,
              coordinates: coords,
            });
            map.addLayer(
              {
                id: "surplus-heat-layer",
                type: "raster",
                source: "surplus-heat-img",
                paint: { "raster-opacity": 0.9, "raster-fade-duration": 0 },
              },
              "radius-line"
            );
          }
          void heatSrc;
        }
      } else {
        if (map.getLayer("surplus-heat-layer")) map.removeLayer("surplus-heat-layer");
        if (map.getSource("surplus-heat-img")) map.removeSource("surplus-heat-img");
      }

      // Bubble anchors (taluka surplus)
      const bubbles = {
        type: "FeatureCollection" as const,
        features: talukas
          .filter((t) => t.lat != null && t.lon != null)
          .map((t) => ({
            type: "Feature" as const,
            properties: {
              surplus: t.totalSurplusT || 0,
              name: t.taluka,
              ktpa: ((t.totalSurplusT || 0) / 1000).toFixed(1),
            },
            geometry: { type: "Point" as const, coordinates: [t.lon!, t.lat!] },
          })),
      };
      const bubbleSrc = map.getSource("talukas") as GeoJSONSource | undefined;
      if (bubbleSrc) bubbleSrc.setData(bubbles);
      else {
        map.addSource("talukas", { type: "geojson", data: bubbles });
        map.addLayer({
          id: "taluka-bubbles",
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
              9,
              250000,
              16,
            ],
            "circle-color": "#22c55e",
            "circle-opacity": 0.35,
            "circle-stroke-width": 1.25,
            "circle-stroke-color": "#166534",
          },
        });
      }

      const napierFeatures = {
        type: "FeatureCollection" as const,
        features: napierTalukas
          .filter((t) => t.lat != null && t.lon != null)
          .map((t) => {
            const napier = t.napierT || 0;
            const crop = t.cropProductionT || 0;
            return {
              type: "Feature" as const,
              properties: {
                weight: napier > 0 ? napier : crop,
                name: t.taluka,
              },
              geometry: { type: "Point" as const, coordinates: [t.lon!, t.lat!] },
            };
          })
          .filter((f) => (f.properties.weight || 0) > 0),
      };
      const napierSrc = map.getSource("napier") as GeoJSONSource | undefined;
      if (napierSrc) napierSrc.setData(napierFeatures);
      else {
        map.addSource("napier", { type: "geojson", data: napierFeatures });
        map.addLayer({
          id: "napier-bubbles",
          type: "circle",
          source: "napier",
          paint: {
            "circle-radius": ["interpolate", ["linear"], ["get", "weight"], 0, 5, 200000, 14, 800000, 20],
            "circle-color": "#0f766e",
            "circle-opacity": 0.32,
            "circle-stroke-width": 1.25,
            "circle-stroke-color": "#115e59",
          },
        });
      }

      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];

      markersRef.current.push(
        new Marker({ element: centerPin(), anchor: "bottom" })
          .setLngLat([center.lon, center.lat])
          .addTo(map)
      );

      for (const p of pellets.slice(0, 80)) {
        if (p.lat == null || p.lon == null) continue;
        const el = document.createElement("div");
        el.className = "h-2.5 w-2.5 rounded-full border border-white bg-amber-500 shadow";
        el.title = p.company || "Pellet unit";
        markersRef.current.push(new Marker({ element: el }).setLngLat([p.lon, p.lat]).addTo(map));
      }
      for (const c of closed.slice(0, 40)) {
        if (c.lat == null || c.lon == null) continue;
        const el = document.createElement("div");
        el.className = "h-2.5 w-2.5 rounded-full border border-white bg-red-600 shadow";
        el.title = c.name || "Closed plant";
        markersRef.current.push(new Marker({ element: el }).setLngLat([c.lon, c.lat]).addTo(map));
      }
      for (const p of plants.slice(0, 80)) {
        const el = document.createElement("div");
        el.className = "h-3.5 w-3.5 rotate-45 border border-white bg-amber-600 shadow";
        el.title = p.label;
        markersRef.current.push(new Marker({ element: el }).setLngLat([p.lon, p.lat]).addTo(map));
      }
      for (const d of demand.slice(0, 40)) {
        const el = document.createElement("div");
        const size = Math.max(10, Math.min(22, 8 + (d.weight || 0) / 4));
        el.style.width = `${size}px`;
        el.style.height = `${size}px`;
        el.className = "rounded-full border-2 border-white bg-sky-600/80 shadow";
        el.title = d.label;
        markersRef.current.push(new Marker({ element: el }).setLngLat([d.lon, d.lat]).addTo(map));
      }

      const fitKey = `${center.lat.toFixed(5)},${center.lon.toFixed(5)},${radiusKm}`;
      if (fittedKey.current !== fitKey) {
        fittedKey.current = fitKey;
        userMoved.current = false;
        programmatic.current = true;
        fitCatchment(map, center.lat, center.lon, radiusKm);
        const done = () => {
          programmatic.current = false;
        };
        map.once("moveend", done);
        window.setTimeout(done, 600);
      } else if (!userMoved.current) {
        programmatic.current = true;
        fitCatchment(map, center.lat, center.lon, radiusKm, 0);
        const done = () => {
          programmatic.current = false;
        };
        map.once("moveend", done);
        window.setTimeout(done, 80);
      }
    };

    syncRef.current = sync;
    // Sources exist after the first paint even while tiles are still loading.
    if (map.getSource("radius") || map.isStyleLoaded()) sync();
  }, [center.lat, center.lon, radiusKm, talukas, napierTalukas, pellets, closed, plants, demand, showBhuvan, bhuvanLayer]);

  if (unsupported) return <MapFallback height="100%" />;

  return <div ref={ref} className="h-full w-full rounded-xl" />;
}
