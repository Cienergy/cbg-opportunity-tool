import type { StyleSpecification } from "maplibre-gl";

/** MapLibre style helpers — streets (OpenFreeMap) + satellite (Esri imagery). */

export type BasemapId = "streets" | "satellite";

export const STREET_STYLE = "https://tiles.openfreemap.org/styles/positron";

/** Raster satellite style (high-res screening stand-in; SkyWatch-class commercial imagery is linked in Earth Obs). */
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

export function styleForBasemap(id: BasemapId): string | StyleSpecification {
  return id === "satellite" ? satelliteStyle() : STREET_STYLE;
}
