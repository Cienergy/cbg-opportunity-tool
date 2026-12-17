# Canopy Desk

**Layer 1 directional site-selection & IC decision platform** for Cienergy bioenergy.

Unifies:

1. **CBG Feasibility Desk** — 624 districts, 309 Gas Authorizations, pipelines  
2. **Location Analysis PAN India** — 1,235 talukas, sugar mills, sawmills, pellet/briquette units, closed plants  
3. **Canopy-style catchment view** — radius explorer with surplus waterfall + Layer 2 GeoJSON/KML export  

## Business modes

- **CBG** — Demand (home + nearby GAs) · Biomass · Pipeline · Competition → Invest / Watch / Pass  
- **Pellets & Briquettes** — Industrial offtake · Dry surplus · Competition/closed plants · Road logistics  

## Surfaces

| Surface | Route |
| --- | --- |
| Opportunity Scanner | `#/scan` |
| District / IC dossier | `#/` |
| GA dossier | `#/gas` |
| Catchment Explorer | `#/catchment` |
| Compare & M&A | `#/compare` |
| Thresholds Studio | `#/thresholds` |

`Cmd/Ctrl + K` opens the command palette.

## Local

```bash
npm install
npm run data
npm run dev
```

### Source workbooks

- `data/CBG Analysis with Summary 3Y. incl.xlsx`
- `data/Location Analysis - PAN India (Investor v5).xlsx`

`npm run data` merges both into `public/data/dataset.json`.

## Stack

React + TypeScript + Vite · Tailwind CSS · MapLibre GL · Leaflet (India choropleth) · Recharts · Lucide
