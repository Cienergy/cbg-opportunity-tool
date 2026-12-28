import type { Map as MaplibreMap } from "maplibre-gl";

type Padding = { top: number; right: number; bottom: number; left: number };

export type MapInset = Partial<Padding>;

/** Base padding plus room for panels floating over the map. */
export function insetPadding(map: MaplibreMap, inset: MapInset = {}): Padding {
  const canvas = map.getCanvas();
  const span = Math.min(canvas.clientWidth || 320, canvas.clientHeight || 320);
  const base = Math.max(18, Math.min(52, Math.round(span * 0.08)));
  return {
    top: base + (inset.top || 0),
    right: base + (inset.right || 0),
    bottom: base + (inset.bottom || 0),
    left: base + (inset.left || 0),
  };
}

/** Southwest and northeast corners of a catchment circle. */
export function catchmentBounds(
  lat: number,
  lon: number,
  radiusKm: number
): [[number, number], [number, number]] {
  const dLat = radiusKm / 110.574;
  const cos = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const dLon = radiusKm / (111.32 * cos);
  return [
    [lon - dLon, lat - dLat],
    [lon + dLon, lat + dLat],
  ];
}

export function circlePolygon(lat: number, lon: number, radiusKm: number, points = 64) {
  const coords: [number, number][] = [];
  const R = 6371;
  const lat1 = (lat * Math.PI) / 180;
  const lon1 = (lon * Math.PI) / 180;
  const ang = radiusKm / R;
  for (let i = 0; i <= points; i++) {
    const bearing = (i / points) * 2 * Math.PI;
    const lat2 = Math.asin(Math.sin(lat1) * Math.cos(ang) + Math.cos(lat1) * Math.sin(ang) * Math.cos(bearing));
    const lon2 =
      lon1 +
      Math.atan2(Math.sin(bearing) * Math.sin(ang) * Math.cos(lat1), Math.cos(ang) - Math.sin(lat1) * Math.sin(lat2));
    coords.push([(lon2 * 180) / Math.PI, (lat2 * 180) / Math.PI]);
  }
  return coords;
}

/** Fit a bounding box, dropping the panel room when it would leave too little map. */
export function fitBoundsInset(
  map: MaplibreMap,
  bounds: [[number, number], [number, number]],
  { duration = 450, inset = {}, maxZoom = 12 }: { duration?: number; inset?: MapInset; maxZoom?: number } = {}
) {
  map.resize();
  const padding = insetPadding(map, inset);
  const canvas = map.getCanvas();
  const w = canvas.clientWidth || 320;
  const h = canvas.clientHeight || 320;
  const fits = w - padding.left - padding.right > 160 && h - padding.top - padding.bottom > 160;
  map.fitBounds(bounds, { padding: fits ? padding : insetPadding(map), duration, maxZoom });
}

/** Frame the catchment so the ring stays inside the map, including narrow panes. */
export function fitCatchment(
  map: MaplibreMap,
  lat: number,
  lon: number,
  radiusKm: number,
  duration = 450,
  inset: MapInset = {}
) {
  map.resize();
  const padding = insetPadding(map, inset);
  const canvas = map.getCanvas();
  const w = canvas.clientWidth || 320;
  const h = canvas.clientHeight || 320;
  // Drop the panel room when it would leave too little map for the ring.
  const fits = w - padding.left - padding.right > 160 && h - padding.top - padding.bottom > 160;
  map.fitBounds(catchmentBounds(lat, lon, radiusKm), {
    padding: fits ? padding : insetPadding(map),
    duration,
    maxZoom: 12,
  });
}
