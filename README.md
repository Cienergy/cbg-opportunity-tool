# Bioenergy Intelligence Platform

Layer-1 site selection for CBG and pellets/briquettes. Districts are scored with **C–A–P–S**:

1. **C — Cultivate** (crop / NDVI / soil signals)
2. **A — Aggregate** (residue available to collect)
3. **P — Process** (existing CBG or pellet processors)
4. **S — Sell** (pipeline / route to market)

Bands are **High / Med / Low** (no Invest language).

## Scan

**Scan** ranks taluka centres from select parameters (state, district, radius, biomass, pipeline, demand) and pins them on a MapLibre map with the chosen radius.

## Maps

MapLibre GL + OpenFreeMap basemaps (no Leaflet). Surplus heat/bubbles follow the Canopy (SBF / BIP) ramp. Optional **ISRO Bhuvan** LULC WMS overlay.

## Live APIs

- `GET /api/agro?action=bundle&lat=&lon=` — Agromonitoring weather, soil, NDVI (`AGROMONITORING_API_KEY`)
- `GET /api/bhuvan?action=catalog|tile-template|probe` — Bhuvan WMS helpers

## Scripts

```bash
npm run data      # rebuild public/data/dataset.json from Excel
npm run dev       # Vite + local /api middleware
npm run build
npm run build:gh  # GitHub Pages base path
```

## Data

- `data/CBG Analysis with Summary 3Y. incl.xlsx`
- `data/Location Analysis - PAN India (Investor v5).xlsx`
