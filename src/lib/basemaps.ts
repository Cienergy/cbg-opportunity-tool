import type { StyleSpecification } from "maplibre-gl";

/** MapLibre style helpers — streets (Carto raster) + satellite (Esri imagery). */

export type BasemapId = "streets" | "satellite";

/** Reliable raster streets — avoids blank canvases when vector tile CDNs flake. */
export function streetStyle(): StyleSpecification {
  return {
    version: 8,
    name: "Canopy Streets",
    sources: {
      carto: {
        type: "raster",
        tiles: [
          "https://a.basemaps.cartocdn.com/light_all/{z}/{x}/{y}@2x.png",
          "https://b.basemaps.cartocdn.com/light_all/{z}/{x}/{y}@2x.png",
          "https://c.basemaps.cartocdn.com/light_all/{z}/{x}/{y}@2x.png",
        ],
        tileSize: 256,
        attribution: "© OpenStreetMap © CARTO",
        maxzoom: 20,
      },
    },
    layers: [
      {
        id: "carto-light",
        type: "raster",
        source: "carto",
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
    glyphs: "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf",
  };
}

export function styleForBasemap(id: BasemapId): StyleSpecification {
  return id === "satellite" ? satelliteStyle() : streetStyle();
}

/** Default streets style for Scan / India maps. */
export const STREET_STYLE = streetStyle();
