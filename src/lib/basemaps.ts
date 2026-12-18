import type { StyleSpecification } from "maplibre-gl";

/** MapLibre style helpers — streets + satellite (Esri raster, no API key). */

export type BasemapId = "streets" | "satellite";

/** Keyless Esri streets raster — paints reliably in browser and on Pages. */
export function streetStyle(): StyleSpecification {
  return {
    version: 8,
    name: "Canopy Streets",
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
    name: "Canopy Satellite",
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
  return id === "satellite" ? satelliteStyle() : streetStyle();
}

export const STREET_STYLE = streetStyle();
