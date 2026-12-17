# Canopy Desk

Layer-1 site selection for CBG and pellets/briquettes. Districts are scored with **C–A–P–S**:

1. **C — Cultivation** (crop / NDVI / soil signals)
2. **A — Available residue** (net surplus after competitor use)
3. **P — Competition** (CBG + pellet/briquette density, closed plants)
4. **S — Transport** (pipeline tier, mills, haul anchors)

Bands are **High / Med / Low** (no Invest language).

## Maps

MapLibre GL + OpenFreeMap basemaps (no Leaflet). Catchment heat/bubbles follow the Canopy (SBF / BIP) surplus ramp. Optional **ISRO Bhuvan** LULC WMS overlay.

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
