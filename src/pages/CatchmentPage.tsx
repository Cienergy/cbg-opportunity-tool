import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CatchmentMap } from "../components/CatchmentMap";
import { MapLayerPanel } from "../components/MapLayerPanel";
import { Button, Card, CardBody, CardHeader, Field, PageIntro, Select, Stat } from "../components/ui";
import { useData } from "../lib/DataContext";
import type { BasemapId } from "../lib/basemaps";
import { bhuvanLulcForState } from "../lib/bhuvanLayers";
import { fetchAgroBundle, latestNdvi, type AgroBundle } from "../lib/liveData";
import { matchesState } from "../lib/types";
import { fmt, haversineKm } from "../lib/utils";

export function CatchmentPage() {
  const { data, mode, loading, error } = useData();
  const [searchParams, setSearchParams] = useSearchParams();
  const [radiusKm, setRadiusKm] = useState(() => {
    const r = Number(new URLSearchParams(window.location.hash.split("?")[1] || "").get("radius"));
    if (Number.isFinite(r) && r > 0) return r;
    return mode === "pellet" ? 175 : 45;
  });
  const [basemap, setBasemap] = useState<BasemapId>("streets");
  const [layersOpen, setLayersOpen] = useState(true);
  const [layers, setLayers] = useState({
    talukas: true,
    competitors: true,
    closed: true,
    bhuvan: true,
  });
  const [agro, setAgro] = useState<AgroBundle | null>(null);

  useEffect(() => {
    const r = Number(searchParams.get("radius") || "");
    if (Number.isFinite(r) && r > 0) setRadiusKm(r);
  }, [searchParams]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [searchParams.get("lat"), searchParams.get("lon"), searchParams.get("district")]);

  const state = searchParams.get("state") || "";
  const district = searchParams.get("district") || "";

  const selectedDistrict = useMemo(() => {
    if (!data) return null;
    const inState = (s: string) =>
      data.districts.filter((d) => matchesState(d.state, s));

    if (state && district) {
      const hit = data.districts.find(
        (d) => matchesState(d.state, state) && d.district?.toLowerCase() === district.toLowerCase()
      );
      if (hit) return hit;
      // District doesn't belong to this state — fall through to first in state
    }
    if (state) {
      const pool = inState(state);
      return (
        pool.find((d) => d.hasLocationCoverage && d.lat != null) || pool[0] || null
      );
    }
    return data.districts.find((d) => d.hasLocationCoverage && d.lat != null) || data.districts[0] || null;
  }, [data, state, district]);

  // Keep URL state/district aligned (district always under the active state)
  useEffect(() => {
    if (!selectedDistrict?.state || !selectedDistrict.district) return;
    const nextState = selectedDistrict.state;
    const nextDistrict = selectedDistrict.district;
    if (matchesState(state, nextState) && district.toLowerCase() === nextDistrict.toLowerCase()) {
      return;
    }
    const next = new URLSearchParams(searchParams);
    next.set("state", nextState);
    next.set("district", nextDistrict);
    setSearchParams(next, { replace: true });
  }, [selectedDistrict, state, district, searchParams, setSearchParams]);

  const center = useMemo(() => {
    const pinLat = searchParams.get("lat");
    const pinLon = searchParams.get("lon");
    if (pinLat && pinLon) {
      return { lat: Number(pinLat), lon: Number(pinLon), label: "Dropped PIN" };
    }
    if (selectedDistrict?.lat != null && selectedDistrict?.lon != null) {
      return {
        lat: selectedDistrict.lat,
        lon: selectedDistrict.lon,
        label: `${selectedDistrict.district}`,
      };
    }
    // fallback Pune-ish for demo when coords missing
    return { lat: 18.52, lon: 73.85, label: selectedDistrict?.district || "Center" };
  }, [searchParams, selectedDistrict]);

  const inRadius = useMemo(() => {
    if (!data) {
      return { talukas: [], pellets: [], closed: [], mills: [], saws: [] };
    }
    const talukas = (data.talukas || [])
      .filter((t) => t.lat != null && t.lon != null)
      .map((t) => ({
        ...t,
        distanceKm: haversineKm(center, { lat: t.lat!, lon: t.lon! }),
      }))
      .filter((t) => t.distanceKm <= radiusKm)
      .sort((a, b) => a.distanceKm - b.distanceKm);

    const pellets = (data.pelletUnits || [])
      .filter((p) => p.lat != null && p.lon != null)
      .map((p) => ({
        ...p,
        distanceKm: haversineKm(center, { lat: p.lat!, lon: p.lon! }),
      }))
      .filter((p) => p.distanceKm <= radiusKm);

    const closed = (data.closedPlants || [])
      .filter((p) => p.lat != null && p.lon != null)
      .map((p) => ({
        ...p,
        distanceKm: haversineKm(center, { lat: p.lat!, lon: p.lon! }),
      }))
      .filter((p) => p.distanceKm <= radiusKm);

    const mills = (data.sugarMills || []).filter((m) =>
      talukas.some(
        (t) =>
          matchesState(t.state, m.state) &&
          t.district?.toLowerCase() === (m.district || "").toLowerCase()
      )
    );
    const saws = (data.sawmills || []).filter((m) =>
      talukas.some(
        (t) =>
          matchesState(t.state, m.state) &&
          t.district?.toLowerCase() === (m.district || "").toLowerCase()
      )
    );

    return { talukas, pellets, closed, mills, saws };
  }, [data, center, radiusKm]);

  const waterfall = useMemo(() => {
    const agro = inRadius.talukas.reduce((s, t) => s + (t.totalSurplusT || 0), 0) / 1000;
    const sawdust = inRadius.talukas.reduce((s, t) => s + (t.sawdustT || 0), 0) / 1000;
    const bagasse = inRadius.mills.reduce((s, m) => s + (m.bagasseSurplusT || 0), 0) / 1000;
    const isPellet = mode === "pellet";
    // Pellets: mapped unit capacity. CBG: district plant capacity proxy (plants lack pins).
    const competitor = isPellet
      ? (inRadius.pellets.reduce((s, p) => s + (p.capacityTpd || 0), 0) * 300) / 1000
      : ((selectedDistrict?.capacityTpd || 0) * 300) / 1000;
    return [
      { name: "Agro surplus", value: agro },
      { name: "Sawdust", value: sawdust },
      { name: "Bagasse", value: bagasse },
      { name: isPellet ? "Pellet use (est.)" : "CBG use (est.)", value: -competitor },
      { name: "Net available", value: agro + sawdust + bagasse - competitor },
    ];
  }, [inRadius, mode, selectedDistrict]);

  useEffect(() => {
    let cancelled = false;
    fetchAgroBundle(center.lat, center.lon)
      .then((b) => {
        if (!cancelled) setAgro(b);
      })
      .catch(() => {
        if (!cancelled) setAgro(null);
      });
    return () => {
      cancelled = true;
    };
  }, [center.lat, center.lon]);

  const seasonality = useMemo(() => {
    const rice = inRadius.talukas.reduce((s, t) => s + t.riceT, 0);
    const wheat = inRadius.talukas.reduce((s, t) => s + t.wheatT, 0);
    const sugar = inRadius.talukas.reduce((s, t) => s + t.sugarcaneT, 0);
    const base = Math.max(1, rice + wheat + sugar);
    const ndviBoost = (latestNdvi(agro) ?? 0.45) * 40;
    return [
      { month: "Jan", rainfall: 8, greenness: 35 + (wheat / base) * 40 },
      { month: "Mar", rainfall: 12, greenness: 30 + (wheat / base) * 25 },
      { month: "May", rainfall: 25, greenness: 28 },
      { month: "Jul", rainfall: 220, greenness: 55 + (rice / base) * 35 },
      { month: "Sep", rainfall: 160, greenness: 62 + (sugar / base) * 20 + ndviBoost * 0.1 },
      { month: "Nov", rainfall: 30, greenness: 48 },
    ];
  }, [inRadius, agro]);

  const exportGeo = (type: "geojson" | "kml") => {
    const features = inRadius.talukas
      .filter((t) => t.lat != null && t.lon != null)
      .map((t) => ({
        type: "Feature" as const,
        properties: {
          taluka: t.taluka,
          district: t.district,
          state: t.state,
          surplusT: t.totalSurplusT,
          distanceKm: t.distanceKm,
        },
        geometry: { type: "Point" as const, coordinates: [t.lon!, t.lat!] },
      }));
    const fc = {
      type: "FeatureCollection",
      features: [
        ...features,
        {
          type: "Feature",
          properties: { name: "catchment-center", radiusKm },
          geometry: { type: "Point", coordinates: [center.lon, center.lat] },
        },
      ],
    };
    if (type === "geojson") {
      const blob = new Blob([JSON.stringify(fc, null, 2)], { type: "application/geo+json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `canopy-catchment-${radiusKm}km.geojson`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }
    const kml = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Canopy Catchment</name>
${features
  .map(
    (f) => `<Placemark><name>${f.properties.taluka}</name><Point><coordinates>${f.geometry.coordinates.join(",")},0</coordinates></Point></Placemark>`
  )
  .join("\n")}
</Document></kml>`;
    const blob = new Blob([kml], { type: "application/vnd.google-earth.kml+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `canopy-catchment-${radiusKm}km.kml`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) return <div className="py-16 text-center text-muted">Loading catchment…</div>;
  if (error || !data || !selectedDistrict) {
    return <div className="py-16 text-center text-pass">{error || "No data"}</div>;
  }

  const states = [...new Set(data.districts.map((d) => d.state).filter(Boolean))].sort() as string[];
  const activeState = state || selectedDistrict.state || "";
  const districts = data.districts
    .filter((d) => matchesState(d.state, activeState) && d.district)
    .map((d) => d.district as string)
    .sort((a, b) => a.localeCompare(b));

  const tri = (data.triangulation || []).find(
    (t) => matchesState(t.state, selectedDistrict.state) && t.district?.toLowerCase() === selectedDistrict.district?.toLowerCase()
  );

  const isPellet = mode === "pellet";
  const modeLabel = isPellet ? "Pellets" : "CBG";
  const competitorCount = isPellet
    ? inRadius.pellets.length
    : selectedDistrict.plantCount || 0;
  const showPelletPins = isPellet && layers.competitors;
  const showClosedPins = isPellet && layers.closed;

  return (
    <div className="space-y-4">
      <PageIntro
        eyebrow="Map workspace"
        title="Catchment"
        body={
          <>
            Drop a pin, set the radius, and read biomass layers for{" "}
            <span className="font-semibold text-navy">{modeLabel}</span>.
          </>
        }
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => exportGeo("geojson")}>
              Export GeoJSON
            </Button>
            <Button variant="secondary" onClick={() => exportGeo("kml")}>
              Export KML
            </Button>
          </div>
        }
      />

      <Card>
        <CardBody className="grid gap-3 md:grid-cols-3">
          <Field label="State">
            <Select
              value={activeState}
              onChange={(e) => {
                const nextState = e.target.value;
                const pool = data.districts.filter((d) => matchesState(d.state, nextState));
                const first =
                  pool.find((d) => d.hasLocationCoverage && d.lat != null) || pool[0];
                setSearchParams({
                  state: nextState,
                  district: first?.district || "",
                });
              }}
            >
              {states.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="District">
            <Select
              value={district || selectedDistrict.district || ""}
              onChange={(e) =>
                setSearchParams({
                  state: activeState,
                  district: e.target.value,
                })
              }
            >
              {districts.map((d) => (
                <option key={`${activeState}-${d}`} value={d}>
                  {d}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={`Radius · ${radiusKm} km`}>
            <input
              type="range"
              min={15}
              max={300}
              value={radiusKm}
              onChange={(e) => setRadiusKm(Number(e.target.value))}
              className="mt-2 w-full"
            />
          </Field>
        </CardBody>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[1.25fr_0.75fr]">
        <Card className="overflow-hidden xl:min-h-full">
          <div className="relative h-[min(72vh,720px)] min-h-[480px] w-full">
            <div className="absolute inset-0">
              <CatchmentMap
                center={center}
                radiusKm={radiusKm}
                talukas={layers.talukas ? inRadius.talukas : []}
                pellets={showPelletPins ? inRadius.pellets : []}
                closed={showClosedPins ? inRadius.closed : []}
                showBhuvan={layers.bhuvan}
                bhuvanLayer={bhuvanLulcForState(selectedDistrict.state)}
                basemap={basemap}
                onPick={(lat, lon) =>
                  setSearchParams({
                    state: state || selectedDistrict.state || "",
                    district: district || selectedDistrict.district || "",
                    lat: String(lat),
                    lon: String(lon),
                  })
                }
              />
            </div>
            <MapLayerPanel
              basemap={basemap}
              onBasemap={setBasemap}
              open={layersOpen}
              onOpenChange={setLayersOpen}
              layers={{
                ...layers,
                showCompetitors: isPellet,
                showClosed: isPellet,
              }}
              onLayers={(patch) => setLayers((l) => ({ ...l, ...patch }))}
            />
            <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-xl border border-line/80 bg-card/95 px-3 py-2 text-xs text-navy shadow-[0_1px_0_rgba(20,36,26,0.05)] backdrop-blur">
              <div className="font-medium">{center.label}</div>
              <div className="text-muted">
                {radiusKm} km · {inRadius.talukas.length} talukas · {competitorCount}{" "}
                {isPellet
                  ? competitorCount === 1
                    ? "pellet unit"
                    : "pellet units"
                  : competitorCount === 1
                    ? "CBG plant (district)"
                    : "CBG plants (district)"}
                {isPellet ? ` · ${inRadius.closed.length} closed` : ""}
                {basemap === "satellite" ? " · satellite" : ""}
              </div>
            </div>
          </div>
        </Card>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Net agro surplus" value={`${fmt(waterfall[0]?.value, 0)} KTPA`} />
            <Stat
              label={isPellet ? "Pellet units" : "CBG plants"}
              value={String(competitorCount)}
            />
            <Stat label="Sugar mills" value={String(inRadius.mills.length)} />
            <Stat label="Sawmills" value={String(inRadius.saws.length)} />
          </div>

          <Card>
            <CardHeader
              title="Residue cross-check"
              subtitle="Our estimate vs Bhuvan and DES"
              action={
                <span
                  className={
                    tri?.badge === "ok"
                      ? "text-invest"
                      : tri?.badge === "warn"
                        ? "text-watch"
                        : tri?.badge === "fail"
                          ? "text-pass"
                          : "text-muted"
                  }
                >
                  {tri?.badge || "n/a"}
                </span>
              }
            />
            <CardBody className="text-sm text-muted">
              {tri
                ? `vs Bhuvan ${fmt((tri.pctVsBhuvan || 0) * 100, 1)}% · vs DES ${fmt((tri.pctVsDes || 0) * 100, 1)}%`
                : "No cross-check for this district yet (available for MH, GJ, MP, UP)."}
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Net surplus waterfall"
              subtitle="KTPA inside radius"
            />
            <CardBody className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={waterfall}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-15} textAnchor="end" height={60} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#16a34a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Agromonitoring · cultivation"
              subtitle={
                agro?.sample
                  ? "Sample feed (key unbound on this host)"
                  : agro?.ok
                    ? "Live NDVI / soil / weather at PIN"
                    : "Live feed unavailable"
              }
            />
            <CardBody className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <div className="text-xs text-muted">NDVI mean</div>
                <div className="tabular font-semibold">{fmt(latestNdvi(agro), 2)}</div>
              </div>
              <div>
                <div className="text-xs text-muted">Soil moisture</div>
                <div className="tabular font-semibold">{fmt(agro?.soil?.moisture, 3)}</div>
              </div>
              <div>
                <div className="text-xs text-muted">Temp</div>
                <div className="tabular font-semibold">
                  {agro?.weather?.tempC != null ? `${fmt(agro.weather.tempC, 1)} °C` : "—"}
                </div>
              </div>
              <div>
                <div className="text-xs text-muted">Sky</div>
                <div className="font-semibold">{agro?.weather?.description || "—"}</div>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Seasonality proxy" subtitle="Crop mix + NDVI boost" />
            <CardBody className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={seasonality}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="rainfall" stroke="#0ea5e9" fill="#bae6fd" name="Rainfall idx" />
                  <Area type="monotone" dataKey="greenness" stroke="#16a34a" fill="#bbf7d0" name="Greenness idx" />
                </AreaChart>
              </ResponsiveContainer>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
