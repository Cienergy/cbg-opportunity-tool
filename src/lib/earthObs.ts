/**
 * Earth-observation sources referenced for Canopy Desk Layer-1 screening.
 * Wired where we have proxies; others deep-link to official portals.
 */

export type EarthObsSource = {
  id: string;
  name: string;
  kind: "live" | "overlay" | "portal";
  summary: string;
  status: "wired" | "basemap" | "external";
  href?: string;
};

export const EARTH_OBS_SOURCES: EarthObsSource[] = [
  {
    id: "agromonitoring",
    name: "Agromonitoring",
    kind: "live",
    summary: "NDVI, soil moisture, and weather at the pin (API).",
    status: "wired",
  },
  {
    id: "bhuvan",
    name: "ISRO Bhuvan LULC",
    kind: "overlay",
    summary: "State land-use / land-cover WMS via same-origin proxy.",
    status: "wired",
    href: "https://bhuvan.nrsc.gov.in/",
  },
  {
    id: "satellite",
    name: "Satellite basemap",
    kind: "overlay",
    summary: "Esri World Imagery for field / canopy context (HFN-style switch).",
    status: "basemap",
  },
  {
    id: "nisar",
    name: "NISAR S-band (Bhoonidhi)",
    kind: "portal",
    summary: "NASA–ISRO radar; crop / moisture structure every ~12 days via ISRO Bhoonidhi.",
    status: "external",
    href: "https://bhoonidhi.nrsc.gov.in/",
  },
  {
    id: "skywatch",
    name: "SkyWatch 1 m basemaps",
    kind: "portal",
    summary: "AI-sharpened Sentinel-2 mosaics (commercial). Use for high-res diligence after shortlist.",
    status: "external",
    href: "https://skywatch.com/",
  },
];
