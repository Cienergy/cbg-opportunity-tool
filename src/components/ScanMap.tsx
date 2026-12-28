import { useEffect, useRef, useState } from "react";
import type { Feature, FeatureCollection } from "geojson";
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
import { mutedStyle } from "../lib/basemaps";
import { fitCatchment, insetPadding, type MapInset } from "../lib/mapCamera";
import { SCAN_FIT_COLORS, type TalukaSuggestion } from "../lib/scanLocations";
import { DESKTOP_QUERY, matchesMedia } from "../lib/useMediaQuery";
import { MapFallback, canUseWebGL } from "./MapFallback";

setWorkerUrl(maplibreWorkerUrl);

type Props = {
  suggestions: TalukaSuggestion[];
  selectedId: string | null;
  highlightId?: string | null;
  radiusKm: number;
  onSelect: (id: string) => void;
  onHover?: (id: string | null) => void;
  /** Room taken by panels floating over the map, in px. */
  inset?: MapInset;
};

const PIN_LAYER = "scan-pins-circle";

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

function labelElement(text: string) {
  const el = document.createElement("div");
  el.className =
    "pointer-events-none -translate-y-3 whitespace-nowrap rounded-lg border border-line bg-white px-2 py-0.5 text-xs font-semibold text-navy shadow";
  el.textContent = text;
  return el;
}

export function ScanMap({
  suggestions,
  selectedId,
  highlightId = null,
  radiusKm,
  onSelect,
  onHover,
  inset,
}: Props) {
  const ref = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MaplibreMap | null>(null);
  const labelRef = useRef<Marker | null>(null);
  const onSelectRef = useRef(onSelect);
  const onHoverRef = useRef(onHover);
  const hoverId = useRef<string | null>(null);
  const syncRef = useRef<() => void>(() => {});
  const emphasisRef = useRef<() => void>(() => {});
  const insetRef = useRef<MapInset>(inset || {});
  useEffect(() => {
    insetRef.current = inset || {};
  });
  const fittedKey = useRef("");
  const userMoved = useRef(false);
  const programmatic = useRef(false);
  const [unsupported, setUnsupported] = useState(() => !canUseWebGL());
  useEffect(() => {
    onSelectRef.current = onSelect;
    onHoverRef.current = onHover;
  }, [onSelect, onHover]);

  useEffect(() => {
    if (unsupported || !ref.current || mapRef.current) return;
    try {
      const map = new MaplibreMap({
        container: ref.current,
        style: mutedStyle(),
        center: [72.5, 22.5],
        zoom: 6,
        attributionControl: false,
      });
      if (matchesMedia(DESKTOP_QUERY)) {
        map.addControl(new NavigationControl({ showCompass: false }), "bottom-right");
      }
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
      const pinAt = (e: MapLayerMouseEvent) => {
        if (!map.getLayer(PIN_LAYER)) return null;
        const id = map.queryRenderedFeatures(e.point, { layers: [PIN_LAYER] })[0]?.properties?.id;
        return typeof id === "string" ? id : null;
      };
      map.on("click", (e: MapLayerMouseEvent) => {
        const id = pinAt(e);
        if (id) onSelectRef.current(id);
      });
      map.on("mousemove", (e: MapLayerMouseEvent) => {
        const id = pinAt(e);
        map.getCanvas().style.cursor = id ? "pointer" : "";
        if (id !== hoverId.current) {
          hoverId.current = id;
          onHoverRef.current?.(id);
        }
      });
      map.on("mouseout", () => {
        if (hoverId.current === null) return;
        hoverId.current = null;
        onHoverRef.current?.(null);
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
        labelRef.current?.remove();
        labelRef.current = null;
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
          id: PIN_LAYER,
          type: "circle",
          source: "scan-pins",
          layout: { "circle-sort-key": ["get", "score"] },
          paint: {
            "circle-radius": ["case", [">=", ["get", "score"], 70], 6, 4.5],
            "circle-color": [
              "case",
              [">=", ["get", "score"], 70],
              SCAN_FIT_COLORS.high,
              [">=", ["get", "score"], 45],
              SCAN_FIT_COLORS.med,
              SCAN_FIT_COLORS.low,
            ],
            "circle-stroke-width": 1,
            "circle-stroke-color": "#ffffff",
            "circle-opacity": 0.9,
          },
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
              paint: { "fill-color": "#3d7a55", "fill-opacity": 0.08 },
            },
            PIN_LAYER
          );
          map.addLayer(
            {
              id: "scan-radius-line",
              type: "line",
              source: "scan-radius",
              paint: { "line-color": "#2f5d42", "line-width": 1.6, "line-dasharray": [3, 2] },
            },
            PIN_LAYER
          );
        }

        const fitKey = `${selected.id},${radiusKm}`;
        if (fittedKey.current !== fitKey || !userMoved.current) {
          const fresh = fittedKey.current !== fitKey;
          fittedKey.current = fitKey;
          if (fresh) userMoved.current = false;
          programmatic.current = true;
          fitCatchment(
            map,
            selected.taluka.lat,
            selected.taluka.lon,
            radiusKm * 1.5,
            fresh ? 450 : 0,
            insetRef.current
          );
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
            { padding: insetPadding(map, insetRef.current), maxZoom: 8 }
          );
          const done = () => {
            programmatic.current = false;
          };
          map.once("moveend", done);
          window.setTimeout(done, 600);
        }
      }
      emphasisRef.current();
    };

    syncRef.current = sync;
    if (map.getSource("scan-pins") || map.isStyleLoaded()) sync();
  }, [suggestions, selectedId, radiusKm]);

  // Ring and label the selected and hovered talukas without rebuilding the layer.
  useEffect(() => {
    const apply = () => {
      const map = mapRef.current;
      if (!map || !map.getLayer(PIN_LAYER)) return;
      const ids = [selectedId, highlightId].filter(Boolean) as string[];
      const on: unknown = ids.length ? ["in", ["get", "id"], ["literal", ids]] : false;
      map.setPaintProperty(PIN_LAYER, "circle-stroke-width", ["case", on, 3, 1] as never);
      map.setPaintProperty(PIN_LAYER, "circle-stroke-color", ["case", on, "#14241a", "#ffffff"] as never);
      map.setPaintProperty(
        PIN_LAYER,
        "circle-radius",
        ["case", on, 8.5, [">=", ["get", "score"], 70], 6, 4.5] as never
      );
      labelRef.current?.remove();
      labelRef.current = null;
      const shown = suggestions.find((s) => s.id === (highlightId || selectedId));
      if (shown?.taluka.lat != null && shown.taluka.lon != null) {
        const text =
          shown.id === highlightId && highlightId !== selectedId
            ? `${shown.taluka.taluka} · ${shown.score}`
            : shown.taluka.taluka || "";
        labelRef.current = new Marker({ element: labelElement(text), anchor: "bottom" })
          .setLngLat([shown.taluka.lon, shown.taluka.lat])
          .addTo(map);
      }
    };
    emphasisRef.current = apply;
    apply();
  }, [selectedId, highlightId, suggestions]);

  const insetKey = `${inset?.top || 0},${inset?.right || 0},${inset?.bottom || 0},${inset?.left || 0}`;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || userMoved.current) return;
    fittedKey.current = "";
    syncRef.current();
  }, [insetKey]);

  if (unsupported) return <MapFallback height="100%" />;

  return <div ref={ref} className="h-full w-full" />;
}
