# Bioenergy Intelligence Platform

Layer-1 site selection for CBG and pellets/briquettes.

## Sign-in

The desk opens with a login page. Accounts live in the `DESK_LOGINS` app secret, one `email:password` per line (or comma-separated; passwords cannot contain commas). Editing the secret signs everyone out. The dataset and live feeds are served only to signed-in visitors through `/api/*`.

## Scan

**Scan** ranks taluka centres from select parameters (state, district, radius, biomass, pipeline, demand) and pins them on a MapLibre map with the chosen radius.

## Maps

MapLibre GL + OpenFreeMap basemaps (no Leaflet). Surplus heat/bubbles follow the Canopy (SBF / BIP) ramp. Optional **ISRO Bhuvan** LULC WMS overlay.

## APIs (signed-in only)

- `GET|POST /api/auth` — session check, `?action=login`, `?action=logout`
- `GET /api/data?file=bootstrap|dataset` — the desk dataset
- `GET /api/agro?action=bundle&lat=&lon=` — live Agromonitoring weather, soil, and NDVI (`AGROMONITORING_API_KEY`); sample readings when the key is unset
- `GET /api/bhuvan?action=catalog|tile-template|proxy|probe` — Bhuvan WMS helpers

## Scripts

```bash
npm run data         # rebuild server/data/*.js from Excel
npm run dev          # Vite + local /api middleware (set DESK_LOGINS to sign in)
npm run build
npm run build:pages  # GitHub Pages forwarding page (DESK_URL)
```

## Data

- `data/CBG Analysis with Summary 3Y. incl.xlsx`
- `data/Location Analysis - PAN India (Investor v5).xlsx`
