import { useEffect, useRef, useState } from "react";
import type { Feature, FeatureCollection, GeoJsonProperties } from "geojson";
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
import { circlePolygon, fitBoundsInset, type MapInset } from "../lib/mapCamera";
import { normalizeStateName } from "../lib/types";
import { DESKTOP_QUERY, matchesMedia } from "../lib/useMediaQuery";
import { MapFallback, canUseWebGL } from "./MapFallback";

setWorkerUrl(maplibreWorkerUrl);

export type MapPoint = {
  id: string;
  lat: number;
  lon: number;
  color: string;
  /** Circle radius in px before emphasis. */
  size?: number;
  label: string;
  hoverLabel?: string;
  /** Letter or short tag drawn inside a persistent badge instead of a plain dot. */
  badge?: string;
};

export type MapRing = { id: string; lat: number; lon: number; radiusKm: number; color: string };

export type StateShading = {
  metricByState: Record<string, number>;
  selectedState?: string | null;
  onStateClick?: (state: string) => void;
};

type Props = {
  points: MapPoint[];
  rings?: MapRing[];
  marks?: { lat: number; lon: number }[];
  states?: StateShading;
  selectedId?: string | null;
  highlightId?: string | null;
  onSelect?: (id: string) => void;
  onHover?: (id: string | null) => void;
  /** Coordinates to frame; the camera refits when `focusKey` changes. */
  focus?: [number, number][];
  focusKey?: string;
  maxZoom?: number;
  inset?: MapInset;
};

const POINT_LAYER = "points-circle";
const STATE_FILL = "states-fill";
const BELOW_LABELS = "esri-gray-labels";
const STATE_RAMP = ["#e8ece9", "#cfe0d3", "#93bca0", "#3d7a55"];

function stateName(props: GeoJsonProperties | null | undefined): string {
  return String(props?.st_nm || props?.NAME_1 || props?.name || "");
}

function shadeStates(geo: FeatureCollection, shading: StateShading): FeatureCollection {
  const lookup = new Map<string, number>();
  for (const [k, v] of Object.entries(shading.metricByState)) lookup.set(normalizeStateName(k), v);
  const selected = shading.selectedState ? normalizeStateName(shading.selectedState) : "";
  return {
    type: "FeatureCollection",
    features: geo.features.map((f: Feature, i) => {
      const name = stateName(f.properties);
      const key = normalizeStateName(name);
      return {
        ...f,
        id: f.id ?? i,
        properties: { st_nm: name, score: lookup.get(key) ?? 0, selected: key === selected ? 1 : 0 },
      };
    }),
  };
}

function labelElement(text: string) {
  const el = document.createElement("div");
  el.className =
    "pointer-events-none -translate-y-3 whitespace-nowrap rounded-lg border border-line bg-white px-2 py-0.5 text-xs font-semibold text-navy shadow";
  el.textContent = text;
  return el;
}

// Scale an inner child: Tailwind's `scale` property would also scale the marker's translate.
function badgeElement(point: MapPoint, onClick: () => void, onHover: (on: boolean) => void) {
  const root = document.createElement("div");
  root.dataset.id = point.id;
  const el = document.createElement("button");
  el.type = "button";
  el.setAttribute("aria-label", point.label);
  el.className =
    "grid h-8 w-8 place-items-center rounded-full border-2 border-white text-sm font-bold text-white shadow-lg transition-transform hover:scale-110";
  el.style.background = point.color;
  el.textContent = point.badge || "";
  el.addEventListener("click", (e) => {
    e.stopPropagation();
    onClick();
  });
  el.addEventListener("mouseenter", () => onHover(true));
  el.addEventListener("mouseleave", () => onHover(false));
  root.appendChild(el);
  return root;
}

function emptyFc(): FeatureCollection {
  return { type: "FeatureCollection", features: [] };
}

export function PointsMap({
  points,
  rings = [],
  marks = [],
  states,
  selectedId = null,
  highlightId = null,
  onSelect,
  onHover,
  focus,
  focusKey = "",
  maxZoom = 9,
  inset,
}: Props) {
  const ref = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MaplibreMap | null>(null);
  const [ready, setReady] = useState(false);
  const [geo, setGeo] = useState<FeatureCollection | null>(null);
  const [unsupported, setUnsupported] = useState(() => !canUseWebGL());
  const labelRef = useRef<Marker | null>(null);
  const badgeRefs = useRef<Marker[]>([]);
  const hoverId = useRef<string | null>(null);
  const userMoved = useRef(false);
  const programmatic = useRef(false);
  const fittedKey = useRef<string | null>(null);
  const handlers = useRef({ onSelect, onHover, onStateClick: states?.onStateClick });
  const insetRef = useRef<MapInset>(inset || {});
  const focusRef = useRef(focus);
  useEffect(() => {
    handlers.current = { onSelect, onHover, onStateClick: states?.onStateClick };
    insetRef.current = inset || {};
    focusRef.current = focus;
  });

  const wantsStates = Boolean(states);
  useEffect(() => {
    if (!wantsStates) return;
    let cancelled = false;
    fetch(`${import.meta.env.BASE_URL}data/india-states.geojson`)
      .then((res) => res.json())
      .then((json: FeatureCollection) => {
        if (!cancelled) setGeo(json);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [wantsStates]);

  useEffect(() => {
    if (unsupported || !ref.current || mapRef.current) return;
    let map: MaplibreMap;
    try {
      map = new MaplibreMap({
        container: ref.current,
        style: mutedStyle(),
        center: [80, 22.5],
        zoom: 4,
        attributionControl: false,
      });
    } catch {
      setUnsupported(true);
      return;
    }
    if (matchesMedia(DESKTOP_QUERY)) map.addControl(new NavigationControl({ showCompass: false }), "bottom-right");
    map.on("movestart", (e) => {
      if (!programmatic.current && (e as { originalEvent?: unknown }).originalEvent) userMoved.current = true;
    });
    map.on("error", (e) => {
      const msg = String((e as { error?: { message?: string } }).error?.message || "");
      if (/webgl|context lost|failed to initialize/i.test(msg)) setUnsupported(true);
    });
    map.on("load", () => {
      map.resize();
      map.addSource("states", { type: "geojson", data: emptyFc() });
      map.addLayer(
        {
          id: STATE_FILL,
          type: "fill",
          source: "states",
          paint: {
            "fill-color": "#e8ece9",
            "fill-opacity": ["interpolate", ["linear"], ["zoom"], 4, 0.6, 6, 0.4, 8, 0.15],
          },
        },
        BELOW_LABELS
      );
      map.addLayer(
        {
          id: "states-line",
          type: "line",
          source: "states",
          paint: {
            "line-color": ["case", ["==", ["get", "selected"], 1], "#14241a", "#9aa8a0"],
            "line-width": ["case", ["==", ["get", "selected"], 1], 2, 0.5],
          },
        },
        BELOW_LABELS
      );
      map.addSource("rings", { type: "geojson", data: emptyFc() });
      map.addLayer({
        id: "rings-fill",
        type: "fill",
        source: "rings",
        paint: { "fill-color": ["get", "color"], "fill-opacity": 0.08 },
      });
      map.addLayer({
        id: "rings-line",
        type: "line",
        source: "rings",
        paint: { "line-color": ["get", "color"], "line-width": 1.6, "line-dasharray": [3, 2] },
      });
      map.addSource("marks", { type: "geojson", data: emptyFc() });
      map.addLayer({
        id: "marks-circle",
        type: "circle",
        source: "marks",
        paint: {
          "circle-radius": 4,
          "circle-color": "#ffffff",
          "circle-stroke-color": "#14241a",
          "circle-stroke-width": 1.4,
        },
      });
      map.addSource("points", { type: "geojson", data: emptyFc() });
      map.addLayer({
        id: POINT_LAYER,
        type: "circle",
        source: "points",
        layout: { "circle-sort-key": ["get", "size"] },
        paint: {
          "circle-radius": ["get", "size"],
          "circle-color": ["get", "color"],
          "circle-opacity": 0.88,
          "circle-stroke-width": 1,
          "circle-stroke-color": "#ffffff",
        },
      });
      setReady(true);
    });

    const pointAt = (e: MapLayerMouseEvent) => {
      if (!map.getLayer(POINT_LAYER)) return null;
      const id = map.queryRenderedFeatures(e.point, { layers: [POINT_LAYER] })[0]?.properties?.id;
      return typeof id === "string" ? id : null;
    };
    map.on("click", (e: MapLayerMouseEvent) => {
      const id = pointAt(e);
      if (id) {
        handlers.current.onSelect?.(id);
        return;
      }
      const state = map.getLayer(STATE_FILL)
        ? map.queryRenderedFeatures(e.point, { layers: [STATE_FILL] })[0]
        : undefined;
      if (state) handlers.current.onStateClick?.(stateName(state.properties));
    });
    map.on("mousemove", (e: MapLayerMouseEvent) => {
      const id = pointAt(e);
      const overState =
        !id && handlers.current.onStateClick && map.getLayer(STATE_FILL)
          ? map.queryRenderedFeatures(e.point, { layers: [STATE_FILL] }).length > 0
          : false;
      map.getCanvas().style.cursor = id || overState ? "pointer" : "";
      if (id !== hoverId.current) {
        hoverId.current = id;
        handlers.current.onHover?.(id);
      }
    });
    map.on("mouseout", () => {
      if (hoverId.current === null) return;
      hoverId.current = null;
      handlers.current.onHover?.(null);
    });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => map.resize()) : null;
    ro?.observe(ref.current);
    mapRef.current = map;
    return () => {
      ro?.disconnect();
      labelRef.current?.remove();
      badgeRefs.current.forEach((m) => m.remove());
      badgeRefs.current = [];
      map.remove();
      mapRef.current = null;
      setReady(false);
    };
  }, [unsupported]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const src = map.getSource("states") as GeoJSONSource | undefined;
    if (!states || !geo) {
      src?.setData(emptyFc());
      return;
    }
    src?.setData(shadeStates(geo, states));
    const max = Math.max(1, ...Object.values(states.metricByState));
    map.setPaintProperty(STATE_FILL, "fill-color", [
      "interpolate",
      ["linear"],
      ["get", "score"],
      0,
      STATE_RAMP[0],
      max * 0.4,
      STATE_RAMP[1],
      max * 0.7,
      STATE_RAMP[2],
      max,
      STATE_RAMP[3],
    ]);
  }, [ready, geo, states]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    (map.getSource("points") as GeoJSONSource).setData({
      type: "FeatureCollection",
      features: points
        .filter((p) => !p.badge)
        .map((p) => ({
          type: "Feature",
          properties: { id: p.id, color: p.color, size: p.size ?? 6 },
          geometry: { type: "Point", coordinates: [p.lon, p.lat] },
        })),
    });
    badgeRefs.current.forEach((m) => m.remove());
    badgeRefs.current = points
      .filter((p) => p.badge)
      .map((p) =>
        new Marker({
          element: badgeElement(
            p,
            () => handlers.current.onSelect?.(p.id),
            (on) => handlers.current.onHover?.(on ? p.id : null)
          ),
        })
          .setLngLat([p.lon, p.lat])
          .addTo(map)
      );
    (map.getSource("rings") as GeoJSONSource).setData({
      type: "FeatureCollection",
      features: rings.map((r) => ({
        type: "Feature",
        properties: { id: r.id, color: r.color },
        geometry: { type: "Polygon", coordinates: [circlePolygon(r.lat, r.lon, r.radiusKm)] },
      })),
    });
    (map.getSource("marks") as GeoJSONSource).setData({
      type: "FeatureCollection",
      features: marks.map((m) => ({
        type: "Feature",
        properties: {},
        geometry: { type: "Point", coordinates: [m.lon, m.lat] },
      })),
    });
  }, [ready, points, rings, marks]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const ids = [selectedId, highlightId].filter(Boolean) as string[];
    const on: unknown = ids.length ? ["in", ["get", "id"], ["literal", ids]] : false;
    map.setPaintProperty(POINT_LAYER, "circle-stroke-width", ["case", on, 3, 1] as never);
    map.setPaintProperty(POINT_LAYER, "circle-stroke-color", ["case", on, "#14241a", "#ffffff"] as never);
    map.setPaintProperty(POINT_LAYER, "circle-radius", ["case", on, ["+", ["get", "size"], 3], ["get", "size"]] as never);
    for (const marker of badgeRefs.current) {
      const root = marker.getElement();
      const el = root.firstElementChild as HTMLElement | null;
      if (!el) continue;
      const id = root.dataset.id;
      el.style.outline = id && ids.includes(id) ? "3px solid #14241a" : "";
      el.style.outlineOffset = "1px";
    }
    labelRef.current?.remove();
    labelRef.current = null;
    const shown = points.find((p) => p.id === (highlightId || selectedId));
    if (shown && !shown.badge) {
      const text = shown.id === highlightId && highlightId !== selectedId ? shown.hoverLabel || shown.label : shown.label;
      labelRef.current = new Marker({ element: labelElement(text), anchor: "bottom", offset: [0, -4] })
        .setLngLat([shown.lon, shown.lat])
        .addTo(map);
    }
  }, [ready, points, selectedId, highlightId]);

  const insetKey = `${inset?.top || 0},${inset?.right || 0},${inset?.bottom || 0},${inset?.left || 0}`;
  useEffect(() => {
    const map = mapRef.current;
    const coords = focusRef.current;
    if (!ready || !map || !coords?.length) return;
    const fresh = fittedKey.current !== focusKey;
    if (!fresh && userMoved.current) return;
    if (fresh) userMoved.current = false;
    fittedKey.current = focusKey;
    const lngs = coords.map((c) => c[0]);
    const lats = coords.map((c) => c[1]);
    programmatic.current = true;
    fitBoundsInset(
      map,
      [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ],
      { duration: fresh ? 500 : 0, inset: insetRef.current, maxZoom }
    );
    const done = () => {
      programmatic.current = false;
    };
    map.once("moveend", done);
    window.setTimeout(done, 700);
  }, [ready, focusKey, insetKey, maxZoom]);

  if (unsupported) return <MapFallback height="100%" />;
  return <div ref={ref} className="h-full w-full" />;
}
