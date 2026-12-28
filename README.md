# Bioenergy Intelligence Platform

Layer-1 site selection for CBG and pellets/briquettes.

## Sign-in

The home page is public and has a **Sign in** button; every module needs an account. The dataset and live feeds are served only to signed-in visitors through `/api/*`.

- **Owner account:** set `DESK_ADMIN_EMAIL` and `DESK_ADMIN_PASSWORD` as app secrets. That account is always an administrator and can't be disabled or removed from the desk, so access can't be lost. Changing the password secret signs the owner out.
- **Members:** administrators add, rename, promote, disable, reset, and remove members on **Users & access** (`/#/users`). New and reset accounts get a temporary password, shown once, and must choose their own at the next sign-in. Role changes, resets, and disabling sign that member out everywhere.
- **Roles:** Admin (every module plus user management) and Member (every module).
- Accounts, the session signing key, and an activity log live in the app's Postgres database (`cursor-app.json`, `migrations/`). Locally, without `DATABASE_URL`, they live in `.pglite/`.

## Scan

**Scan** ranks taluka centres from select parameters (state, district, radius, biomass, pipeline, demand) and pins them on a MapLibre map with the chosen radius.

## Maps

MapLibre GL + OpenFreeMap basemaps (no Leaflet). Surplus heat/bubbles follow the Canopy (SBF / BIP) ramp. Optional **ISRO Bhuvan** LULC WMS overlay.

## APIs (signed-in only)

- `GET|POST /api/auth` — session check, `?action=login`, `?action=logout`, `?action=password`, `?action=profile`
- `GET|POST /api/users` — administrators only: list members and activity, `?action=create|update|reset|delete`
- `GET /api/data?file=bootstrap|dataset` — the desk dataset (`?file=summary`, the home page's headline counts, is public)
- `GET /api/agro?action=bundle&lat=&lon=` — live Agromonitoring weather, soil, and NDVI (`AGROMONITORING_API_KEY`); sample readings when the key is unset
- `GET /api/bhuvan?action=catalog|tile-template|proxy|probe` — Bhuvan WMS helpers

## Scripts

```bash
npm run data         # rebuild server/data/*.js from Excel
npm run dev          # Vite + local /api middleware (set DESK_ADMIN_EMAIL and DESK_ADMIN_PASSWORD to sign in)
npm run build        # also applies migrations/ when DATABASE_URL is set
npm run build:pages  # GitHub Pages forwarding page (DESK_URL)
```

## Data

- `data/CBG Analysis with Summary 3Y. incl.xlsx`
- `data/Location Analysis - PAN India (Investor v5).xlsx`
