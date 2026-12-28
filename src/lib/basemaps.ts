import type { StyleSpecification } from "maplibre-gl";

/** MapLibre style helpers — muted, streets and satellite (Esri raster, no API key). */

export type BasemapId = "muted" | "streets" | "satellite";

export const BASEMAP_OPTIONS: { id: BasemapId; label: string }[] = [
  { id: "muted", label: "Muted" },
  { id: "streets", label: "Streets" },
  { id: "satellite", label: "Satellite" },
];

/** Light grey canvas so data layers carry the colour. */
export function mutedStyle(): StyleSpecification {
  return {
    version: 8,
    name: "Muted",
    sources: {
      esriGray: {
        type: "raster",
        tiles: [
          "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
        ],
        tileSize: 256,
        attribution: "Esri · HERE · Garmin · OpenStreetMap contributors",
        maxzoom: 16,
      },
      esriGrayLabels: {
        type: "raster",
        tiles: [
          "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
        ],
        tileSize: 256,
        maxzoom: 16,
      },
    },
    layers: [
      { id: "esri-gray", type: "raster", source: "esriGray" },
      { id: "esri-gray-labels", type: "raster", source: "esriGrayLabels", paint: { "raster-opacity": 0.85 } },
    ],
  };
}

/** Keyless Esri streets raster — paints reliably in browser and on Pages. */
export function streetStyle(): StyleSpecification {
  return {
    version: 8,
    name: "Streets",
    sources: {
      esriStreets: {
        type: "raster",
        tiles: [
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
        ],
        tileSize: 256,
        attribution: "Esri · OpenStreetMap contributors",
        maxzoom: 19,
      },
    },
    layers: [
      {
        id: "esri-streets",
        type: "raster",
        source: "esriStreets",
        paint: { "raster-opacity": 1 },
      },
    ],
  };
}

/** Raster satellite style (high-res screening stand-in). */
export function satelliteStyle(): StyleSpecification {
  return {
    version: 8,
    name: "Satellite",
    sources: {
      esri: {
        type: "raster",
        tiles: [
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        ],
        tileSize: 256,
        attribution: "Esri · Maxar · Earthstar Geographics",
        maxzoom: 19,
      },
    },
    layers: [
      {
        id: "esri-sat",
        type: "raster",
        source: "esri",
        paint: { "raster-opacity": 1 },
      },
    ],
  };
}

export function styleForBasemap(id: BasemapId): StyleSpecification {
  if (id === "satellite") return satelliteStyle();
  if (id === "streets") return streetStyle();
  return mutedStyle();
}

export const STREET_STYLE = streetStyle();
