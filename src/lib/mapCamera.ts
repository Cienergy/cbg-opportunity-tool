import type { Map as MaplibreMap } from "maplibre-gl";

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

/** Frame the catchment so the ring stays inside the map, including narrow panes. */
export function fitCatchment(
  map: MaplibreMap,
  lat: number,
  lon: number,
  radiusKm: number,
  duration = 450
) {
  map.resize();
  const canvas = map.getCanvas();
  const span = Math.min(canvas.clientWidth || 320, canvas.clientHeight || 320);
  const padding = Math.max(18, Math.min(52, Math.round(span * 0.08)));
  map.fitBounds(catchmentBounds(lat, lon, radiusKm), {
    padding,
    duration,
    maxZoom: 12,
  });
}
