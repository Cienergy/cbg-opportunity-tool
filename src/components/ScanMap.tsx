import { useEffect, useRef, useState } from "react";
import type { Feature, FeatureCollection } from "geojson";
import {
  Map as MaplibreMap,
  NavigationControl,
  Popup,
  setWorkerUrl,
  type GeoJSONSource,
  type MapLayerMouseEvent,
} from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import { streetStyle } from "../lib/basemaps";
import { fitCatchment } from "../lib/mapCamera";
import type { TalukaSuggestion } from "../lib/scanLocations";
import { MapFallback, canUseWebGL } from "./MapFallback";

setWorkerUrl(maplibreWorkerUrl);

type Props = {
  suggestions: TalukaSuggestion[];
  selectedId: string | null;
  radiusKm: number;
  onSelect: (id: string) => void;
  /** px number or CSS size (e.g. "100%") for laptop panes */
  height?: number | string;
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

export function ScanMap({ suggestions, selectedId, radiusKm, onSelect, height = "100%" }: Props) {
  const ref = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MaplibreMap | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const onSelectRef = useRef(onSelect);
  const syncRef = useRef<() => void>(() => {});
  const fittedKey = useRef("");
  const userMoved = useRef(false);
  const programmatic = useRef(false);
  const [unsupported, setUnsupported] = useState(() => !canUseWebGL());
  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    if (unsupported || !ref.current || mapRef.current) return;
    try {
      const map = new MaplibreMap({
        container: ref.current,
        style: streetStyle(),
        center: [72.5, 22.5],
        zoom: 6,
        attributionControl: false,
      });
      map.addControl(new NavigationControl({ showCompass: false }), "top-right");
      map.on("movestart", (e) => {
        if (!programmatic.current && (e as { originalEvent?: unknown }).originalEvent) userMoved.current = true;
      });
      map.on("load", () => {
        map.resize();
        syncRef.current();
      });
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
        popupRef.current?.remove();
        map.remove();
        mapRef.current = null;
      };
    } catch {
      setUnsupported(true);
    }
  }, [unsupported]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const sync = () => {
      if (!map.getSource("scan-pins") && !map.isStyleLoaded()) return;
      const features = suggestions
        .filter((s) => s.taluka.lat != null && s.taluka.lon != null)
        .map((s) => ({
          type: "Feature" as const,
          properties: {
            id: s.id,
            score: s.score,
            selected: s.id === selectedId ? 1 : 0,
            name: s.taluka.taluka,
            district: s.taluka.district,
            surplus: Math.round(s.biomassInRadiusKtpa),
          },
          geometry: {
            type: "Point" as const,
            coordinates: [s.taluka.lon!, s.taluka.lat!],
          },
        }));

      const fc = { type: "FeatureCollection" as const, features };
      const src = map.getSource("scan-pins") as GeoJSONSource | undefined;
      if (src) src.setData(fc);
      else {
        map.addSource("scan-pins", { type: "geojson", data: fc });
        map.addLayer({
          id: "scan-pins-halo",
          type: "circle",
          source: "scan-pins",
          paint: {
            "circle-radius": ["case", ["==", ["get", "selected"], 1], 16, 10],
            "circle-color": "#0ea5e9",
            "circle-opacity": ["case", ["==", ["get", "selected"], 1], 0.25, 0],
          },
        });
        map.addLayer({
          id: "scan-pins-circle",
          type: "circle",
          source: "scan-pins",
          paint: {
            "circle-radius": [
              "interpolate",
              ["linear"],
              ["get", "score"],
              30,
              5,
              70,
              8,
              100,
              11,
            ],
            "circle-color": [
              "interpolate",
              ["linear"],
              ["get", "score"],
              30,
              "#94a3b8",
              45,
              "#ca8a04",
              70,
              "#16a34a",
              100,
              "#14532d",
            ],
            "circle-stroke-width": ["case", ["==", ["get", "selected"], 1], 2.5, 1],
            "circle-stroke-color": ["case", ["==", ["get", "selected"], 1], "#0284c7", "#fff"],
            "circle-opacity": 0.9,
          },
        });

        map.on("mouseenter", "scan-pins-circle", () => {
          map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", "scan-pins-circle", () => {
          map.getCanvas().style.cursor = "";
        });
        map.on("click", "scan-pins-circle", (e: MapLayerMouseEvent) => {
          const f = e.features?.[0];
          const id = f?.properties?.id;
          if (typeof id === "string") onSelectRef.current(id);
        });
      }

      const selected = suggestions.find((s) => s.id === selectedId);
      if (selected?.taluka.lat != null && selected.taluka.lon != null) {
        const circle = circlePolygon(selected.taluka.lat, selected.taluka.lon, radiusKm);
        const rSrc = map.getSource("scan-radius") as GeoJSONSource | undefined;
        if (rSrc) rSrc.setData(circle);
        else {
          map.addSource("scan-radius", { type: "geojson", data: circle });
          map.addLayer(
            {
              id: "scan-radius-fill",
              type: "fill",
              source: "scan-radius",
              paint: { "fill-color": "#16a34a", "fill-opacity": 0.1 },
            },
            "scan-pins-halo"
          );
          map.addLayer(
            {
              id: "scan-radius-line",
              type: "line",
              source: "scan-radius",
              paint: { "line-color": "#14532d", "line-width": 2 },
            },
            "scan-pins-halo"
          );
        }

        popupRef.current?.remove();
        popupRef.current = new Popup({ closeButton: false, offset: 12 })
          .setLngLat([selected.taluka.lon, selected.taluka.lat])
          .setHTML(
            `<strong>${selected.taluka.taluka}</strong><br/>${selected.taluka.district} · score ${selected.score}<br/>${radiusKm} km catchment · ${Math.round(selected.biomassInRadiusKtpa)} KTPA`
          )
          .addTo(map);

        const fitKey = `${selected.id},${radiusKm}`;
        if (fittedKey.current !== fitKey || !userMoved.current) {
          const fresh = fittedKey.current !== fitKey;
          fittedKey.current = fitKey;
          if (fresh) userMoved.current = false;
          programmatic.current = true;
          fitCatchment(map, selected.taluka.lat, selected.taluka.lon, radiusKm, fresh ? 450 : 0);
          const done = () => {
            programmatic.current = false;
          };
          map.once("moveend", done);
          window.setTimeout(done, fresh ? 600 : 80);
        }
      } else if (features.length) {
        const empty: FeatureCollection = {
          type: "FeatureCollection",
          features: [] as Feature[],
        };
        const rSrc = map.getSource("scan-radius") as GeoJSONSource | undefined;
        if (rSrc) rSrc.setData(empty);
        popupRef.current?.remove();
        const fitKey = `all:${features.length}`;
        if (!userMoved.current) {
          fittedKey.current = fitKey;
          const lngs = features.map((f) => f.geometry.coordinates[0]);
          const lats = features.map((f) => f.geometry.coordinates[1]);
          programmatic.current = true;
          map.fitBounds(
            [
              [Math.min(...lngs), Math.min(...lats)],
              [Math.max(...lngs), Math.max(...lats)],
            ],
            { padding: 48, maxZoom: 8 }
          );
          const done = () => {
            programmatic.current = false;
          };
          map.once("moveend", done);
          window.setTimeout(done, 600);
        }
      }
    };

    syncRef.current = sync;
    if (map.getSource("scan-pins") || map.isStyleLoaded()) sync();
  }, [suggestions, selectedId, radiusKm]);

  if (unsupported) return <MapFallback height={height} />;

  return (
    <div
      className="relative w-full overflow-hidden rounded-2xl border border-line/80 shadow-[0_1px_0_rgba(20,36,26,0.04)]"
      style={{ height }}
    >
      <div ref={ref} className="h-full w-full" />
      <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg border border-line bg-white/95 px-2.5 py-1.5 text-[11px] text-muted shadow-sm">
        {suggestions.length} taluka centres · green = stronger fit
      </div>
    </div>
  );
}
