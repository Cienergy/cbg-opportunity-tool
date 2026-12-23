import { useEffect, useRef, useState } from "react";
import type { Feature, FeatureCollection, GeoJsonProperties } from "geojson";
import {
  Map as MaplibreMap,
  NavigationControl,
  setWorkerUrl,
  type GeoJSONSource,
  type MapLayerMouseEvent,
} from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import { normalizeStateName } from "../lib/types";
import { streetStyle } from "../lib/basemaps";
import { MapFallback, canUseWebGL } from "./MapFallback";

setWorkerUrl(maplibreWorkerUrl);

type Props = {
  selectedState?: string | null;
  metricByState?: Record<string, number>;
  onSelectState?: (state: string | null) => void;
  height?: number;
};

function stateName(props: GeoJsonProperties | null | undefined): string {
  return String(props?.st_nm || props?.NAME_1 || props?.name || "");
}

function metricFor(name: string, metricByState: Record<string, number>): number {
  if (metricByState[name] != null) return metricByState[name];
  const key = Object.keys(metricByState).find(
    (k) => normalizeStateName(k) === normalizeStateName(name)
  );
  return key ? metricByState[key] : 0;
}

function withScores(
  geo: FeatureCollection,
  metricByState: Record<string, number>,
  selectedState?: string | null
): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: (geo.features || []).map((f: Feature, i: number) => {
      const name = stateName(f.properties);
      const score = metricFor(name, metricByState);
      const selected =
        !!selectedState && normalizeStateName(selectedState) === normalizeStateName(name);
      return {
        ...f,
        id: f.id ?? i,
        properties: {
          ...(f.properties || {}),
          st_nm: name,
          score,
          selected: selected ? 1 : 0,
        },
      };
    }),
  };
}

export function IndiaMap({
  selectedState,
  metricByState = {},
  onSelectState,
  height = 320,
}: Props) {
  const ref = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MaplibreMap | null>(null);
  const geoRef = useRef<FeatureCollection | null>(null);
  const onSelectRef = useRef(onSelectState);
  const [unsupported, setUnsupported] = useState(() => !canUseWebGL());
  onSelectRef.current = onSelectState;

  useEffect(() => {
    if (unsupported || !ref.current || mapRef.current) return;
    let map: MaplibreMap;
    try {
      map = new MaplibreMap({
        container: ref.current,
        style: streetStyle(),
        center: [82, 22.5],
        zoom: 3.6,
        attributionControl: false,
      });
    } catch {
      setUnsupported(true);
      return;
    }
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    map.on("load", () => map.resize());
    map.on("error", (e) => {
      const msg = String((e as { error?: { message?: string } }).error?.message || "");
      if (/webgl|context lost|failed to initialize/i.test(msg)) setUnsupported(true);
    });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => map.resize()) : null;
    if (ref.current) ro?.observe(ref.current);
    requestAnimationFrame(() => map.resize());
    mapRef.current = map;

    let cancelled = false;
    (async () => {
      const res = await fetch(`${import.meta.env.BASE_URL}data/india-states.geojson`);
      const geo = (await res.json()) as FeatureCollection;
      if (cancelled || !mapRef.current) return;
      geoRef.current = geo;

      const paint = () => {
        const scored = withScores(geo, metricByState, selectedState);
        const values = Object.values(metricByState);
        const max = values.length ? Math.max(...values, 1) : 100;
        if (!map.getSource("states")) {
          map.addSource("states", { type: "geojson", data: scored });
          map.addLayer({
            id: "states-fill",
            type: "fill",
            source: "states",
            paint: {
              "fill-color": [
                "interpolate",
                ["linear"],
                ["get", "score"],
                0,
                "#e2e8f0",
                max * 0.4,
                "#86efac",
                max * 0.7,
                "#16a34a",
                max,
                "#14532d",
              ],
              "fill-opacity": 0.82,
            },
          });
          map.addLayer({
            id: "states-line",
            type: "line",
            source: "states",
            paint: {
              "line-color": [
                "case",
                ["==", ["get", "selected"], 1],
                "#0ea5e9",
                "#64748b",
              ],
              "line-width": ["case", ["==", ["get", "selected"], 1], 2.2, 0.6],
            },
          });
          try {
            const bbox = scored.features.reduce(
              (acc, f) => {
                const geom = f.geometry;
                if (!geom) return acc;
                const push = (c: number[]) => {
                  acc[0] = Math.min(acc[0], c[0]);
                  acc[1] = Math.min(acc[1], c[1]);
                  acc[2] = Math.max(acc[2], c[0]);
                  acc[3] = Math.max(acc[3], c[1]);
                };
                const walk = (coords: unknown): void => {
                  if (!Array.isArray(coords) || !coords.length) return;
                  if (typeof coords[0] === "number") push(coords as number[]);
                  else (coords as unknown[]).forEach(walk);
                };
                walk((geom as { coordinates: unknown }).coordinates);
                return acc;
              },
              [Infinity, Infinity, -Infinity, -Infinity] as [number, number, number, number]
            );
            if (Number.isFinite(bbox[0])) {
              map.fitBounds(
                [
                  [bbox[0], bbox[1]],
                  [bbox[2], bbox[3]],
                ],
                { padding: 18, maxZoom: 5.2, duration: 0 }
              );
            }
          } catch {
            /* ignore fit errors */
          }
          map.on("click", "states-fill", (e: MapLayerMouseEvent) => {
            const f = e.features?.[0];
            if (!f) return;
            onSelectRef.current?.(stateName(f.properties));
          });
          map.on("mouseenter", "states-fill", () => {
            map.getCanvas().style.cursor = "pointer";
          });
          map.on("mouseleave", "states-fill", () => {
            map.getCanvas().style.cursor = "";
          });
        } else {
          (map.getSource("states") as GeoJSONSource).setData(scored);
          map.setPaintProperty("states-fill", "fill-color", [
            "interpolate",
            ["linear"],
            ["get", "score"],
            0,
            "#e2e8f0",
            max * 0.4,
            "#86efac",
            max * 0.7,
            "#16a34a",
            max,
            "#14532d",
          ]);
        }
      };

      if (map.isStyleLoaded()) paint();
      else map.once("load", paint);
    })();

    return () => {
      cancelled = true;
      ro?.disconnect();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unsupported]);

  useEffect(() => {
    const map = mapRef.current;
    const geo = geoRef.current;
    if (!map?.getSource("states") || !geo) return;
    const scored = withScores(geo, metricByState, selectedState);
    const values = Object.values(metricByState);
    const max = values.length ? Math.max(...values, 1) : 100;
    (map.getSource("states") as GeoJSONSource).setData(scored);
    try {
      map.setPaintProperty("states-fill", "fill-color", [
        "interpolate",
        ["linear"],
        ["get", "score"],
        0,
        "#e2e8f0",
        max * 0.4,
        "#86efac",
        max * 0.7,
        "#16a34a",
        max,
        "#14532d",
      ]);
    } catch {
      /* style may still be loading */
    }
  }, [metricByState, selectedState]);

  if (unsupported) return <MapFallback height={height} />;

  return (
    <div
      ref={ref}
      className="w-full overflow-hidden rounded-2xl border border-line/80 shadow-[0_1px_0_rgba(20,36,26,0.04)]"
      style={{ height }}
    />
  );
}
