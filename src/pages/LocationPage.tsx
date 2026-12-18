import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { LocationMap } from "../components/LocationMap";
import { MapLayerPanel } from "../components/MapLayerPanel";
import { Button, Card, CardBody, CardHeader, Field, Input, PageIntro, Select, Stat } from "../components/ui";
import { useData } from "../lib/DataContext";
import type { BasemapId } from "../lib/basemaps";
import { bhuvanLulcForState } from "../lib/bhuvanLayers";
import { findDistrictInState, matchesState } from "../lib/types";
import { fmt, haversineKm } from "../lib/utils";

export function LocationPage() {
  const { data, mode, loading, error } = useData();
  const [searchParams, setSearchParams] = useSearchParams();
  const [radiusKm, setRadiusKm] = useState(() => {
    const r = Number(searchParams.get("radius") || "");
    if (Number.isFinite(r) && r > 0) return r;
    return mode === "pellet" ? 175 : 50;
  });
  const [latDraft, setLatDraft] = useState("");
  const [lonDraft, setLonDraft] = useState("");
  const [pinDraft, setPinDraft] = useState(() => searchParams.get("pin") || "");
  const [basemap, setBasemap] = useState<BasemapId>("streets");
  const [layersOpen, setLayersOpen] = useState(true);
  const [layers, setLayers] = useState({
    talukas: true,
    competitors: true,
    closed: true,
    bhuvan: false,
  });

  const state = searchParams.get("state") || "";
  const district = searchParams.get("district") || "";
  const pinLat = searchParams.get("lat");
  const pinLon = searchParams.get("lon");
  const pinLabel = searchParams.get("pin") || "";

  useEffect(() => {
    const r = Number(searchParams.get("radius") || "");
    if (Number.isFinite(r) && r > 0) setRadiusKm(r);
  }, [searchParams]);

  useEffect(() => {
    if (pinLat) setLatDraft(pinLat);
    if (pinLon) setLonDraft(pinLon);
    if (pinLabel) setPinDraft(pinLabel);
  }, [pinLat, pinLon, pinLabel]);

  const selectedDistrict = useMemo(() => {
    if (!data) return null;
    if (state && district) {
      return findDistrictInState(data.districts, state, district);
    }
    if (state) {
      const pool = data.districts.filter((d) => matchesState(d.state, state));
      return pool.find((d) => d.hasLocationCoverage && d.lat != null) || pool[0] || null;
    }
    return data.districts.find((d) => d.hasLocationCoverage && d.lat != null) || data.districts[0] || null;
  }, [data, state, district]);

  // Keep lat/lon fields filled from the active centre when URL has no pin yet
  useEffect(() => {
    if (pinLat && pinLon) return;
    if (!selectedDistrict?.lat || !selectedDistrict?.lon) return;
    setLatDraft(String(selectedDistrict.lat));
    setLonDraft(String(selectedDistrict.lon));
  }, [pinLat, pinLon, selectedDistrict?.lat, selectedDistrict?.lon, selectedDistrict?.district]);

  const center = useMemo(() => {
    if (pinLat && pinLon) {
      return {
        lat: Number(pinLat),
        lon: Number(pinLon),
        label: pinDraft.trim() ? `PIN ${pinDraft.trim()}` : "Dropped PIN",
      };
    }
    if (selectedDistrict?.lat != null && selectedDistrict?.lon != null) {
      return {
        lat: selectedDistrict.lat,
        lon: selectedDistrict.lon,
        label: `${selectedDistrict.district}`,
      };
    }
    return { lat: 22.3, lon: 72.9, label: "Centre" };
  }, [pinLat, pinLon, selectedDistrict, pinDraft]);

  const inRadius = useMemo(() => {
    if (!data) return { talukas: [], pellets: [], closed: [] };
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

    return { talukas, pellets, closed };
  }, [data, center, radiusKm]);

  const agroSurplus = useMemo(
    () => inRadius.talukas.reduce((s, t) => s + (t.totalSurplusKtpa || 0), 0),
    [inRadius.talukas]
  );

  const applyCoords = () => {
    const lat = Number(latDraft);
    const lon = Number(lonDraft);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return;
    const next = new URLSearchParams(searchParams);
    next.set("lat", String(lat));
    next.set("lon", String(lon));
    next.set("radius", String(radiusKm));
    if (pinDraft.trim()) next.set("pin", pinDraft.trim());
    else next.delete("pin");
    if (state) next.set("state", state);
    if (district) next.set("district", district);
    setSearchParams(next);
  };

  const jumpDistrict = (nextState: string, nextDistrict: string) => {
    const d = data ? findDistrictInState(data.districts, nextState, nextDistrict) : null;
    const next = new URLSearchParams();
    next.set("state", d?.state || nextState);
    next.set("district", d?.district || nextDistrict);
    next.set("radius", String(radiusKm));
    if (d?.lat != null && d?.lon != null) {
      next.set("lat", String(d.lat));
      next.set("lon", String(d.lon));
      setLatDraft(String(d.lat));
      setLonDraft(String(d.lon));
    } else {
      next.delete("lat");
      next.delete("lon");
    }
    setSearchParams(next);
  };

  if (loading) return <div className="py-16 text-center text-muted">Loading location…</div>;
  if (error || !data || !selectedDistrict) {
    return <div className="py-16 text-center text-pass">{error || "No data"}</div>;
  }

  const states = [...new Set(data.districts.map((d) => d.state).filter(Boolean))].sort() as string[];
  const activeState = state || selectedDistrict.state || "";
  const districts = data.districts
    .filter((d) => matchesState(d.state, activeState) && d.district)
    .map((d) => d.district as string)
    .sort((a, b) => a.localeCompare(b));

  const isPellet = mode === "pellet";
  const modeLabel = isPellet ? "Pellets" : "CBG";
  const competitorCount = isPellet ? inRadius.pellets.length : selectedDistrict.plantCount || 0;

  return (
    <div className="space-y-4">
      <PageIntro
        eyebrow="Analyse a point"
        title="Location"
        body={
          <>
            Drop a PIN or enter coordinates, set the radius, and read taluka surplus around that
            point for <span className="font-semibold text-navy">{modeLabel}</span>.
          </>
        }
      />

      <Card>
        <CardBody className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <Field label="State">
              <Select
                value={activeState}
                onChange={(e) => {
                  const nextState = e.target.value;
                  const pool = data.districts.filter((d) => matchesState(d.state, nextState));
                  const first =
                    pool.find((d) => d.hasLocationCoverage && d.lat != null) || pool[0];
                  jumpDistrict(nextState, first?.district || "");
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
                onChange={(e) => jumpDistrict(activeState, e.target.value)}
              >
                {districts.map((d) => (
                  <option key={`${activeState}-${d}`} value={d}>
                    {d}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Latitude">
              <Input
                value={latDraft}
                inputMode="decimal"
                placeholder="e.g. 22.3072"
                onChange={(e) => setLatDraft(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && applyCoords()}
              />
            </Field>
            <Field label="Longitude">
              <Input
                value={lonDraft}
                inputMode="decimal"
                placeholder="e.g. 73.1812"
                onChange={(e) => setLonDraft(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && applyCoords()}
              />
            </Field>
            <Field label="PIN (label)">
              <Input
                value={pinDraft}
                placeholder="e.g. 390001"
                onChange={(e) => setPinDraft(e.target.value)}
              />
            </Field>
            <div className="flex flex-col justify-end gap-1">
              <Button variant="primary" onClick={applyCoords}>
                Set PIN
              </Button>
              <div className="text-[11px] text-muted">Or click the map</div>
            </div>
          </div>
          <Field label={`Radius · ${radiusKm} km`}>
            <input
              type="range"
              min={15}
              max={300}
              value={radiusKm}
              onChange={(e) => {
                const v = Number(e.target.value);
                setRadiusKm(v);
                const next = new URLSearchParams(searchParams);
                next.set("radius", String(v));
                setSearchParams(next, { replace: true });
              }}
              className="mt-1 w-full"
            />
          </Field>
        </CardBody>
      </Card>

      <div className="grid min-w-0 items-stretch gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.9fr)] xl:grid-cols-[minmax(0,1.45fr)_minmax(340px,0.85fr)]">
        <Card className="min-w-0 overflow-hidden lg:h-[min(72dvh,740px)]">
          <div className="relative h-[min(68dvh,560px)] min-h-[420px] w-full lg:h-full">
            <div className="absolute inset-0">
              <LocationMap
                center={center}
                radiusKm={radiusKm}
                talukas={layers.talukas ? inRadius.talukas : []}
                pellets={isPellet && layers.competitors ? inRadius.pellets : []}
                closed={isPellet && layers.closed ? inRadius.closed : []}
                showBhuvan={layers.bhuvan}
                bhuvanLayer={bhuvanLulcForState(selectedDistrict.state)}
                basemap={basemap}
                onPick={(lat, lon) => {
                  setLatDraft(lat.toFixed(5));
                  setLonDraft(lon.toFixed(5));
                  const next = new URLSearchParams(searchParams);
                  next.set("lat", String(lat));
                  next.set("lon", String(lon));
                  next.set("radius", String(radiusKm));
                  if (activeState) next.set("state", activeState);
                  if (district || selectedDistrict.district) {
                    next.set("district", district || selectedDistrict.district || "");
                  }
                  setSearchParams(next);
                }}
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
            <div className="pointer-events-none absolute bottom-3 left-3 z-10 max-w-sm rounded-xl border border-line/80 bg-card/95 px-3 py-2 text-xs text-navy shadow-[0_1px_0_rgba(20,36,26,0.05)] backdrop-blur">
              <div className="font-medium">{center.label}</div>
              <div className="tabular text-muted">
                {fmt(center.lat, 4)}° N · {fmt(center.lon, 4)}° E
              </div>
              <div className="mt-0.5 text-muted">
                {radiusKm} km · {inRadius.talukas.length} talukas · {competitorCount}{" "}
                {isPellet ? "pellet units" : "CBG plants (district)"}
              </div>
            </div>
          </div>
        </Card>

        <div className="flex min-h-0 min-w-0 flex-col gap-2 lg:h-[min(72dvh,740px)]">
          <div className="grid w-full shrink-0 grid-cols-2 gap-2 xl:grid-cols-4">
            <Stat label="Surplus" value={`${fmt(agroSurplus, 0)} KTPA`} />
            <Stat label="Talukas" value={String(inRadius.talukas.length)} />
            <Stat label={isPellet ? "Pellet units" : "CBG plants"} value={String(competitorCount)} />
            <Stat
              label="Coords"
              value={`${fmt(center.lat, 2)}, ${fmt(center.lon, 2)}`}
              hint={pinDraft.trim() ? `PIN ${pinDraft.trim()}` : "Map or Set PIN"}
            />
          </div>

          <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <CardHeader
              title="Nearest talukas"
              subtitle={`Inside ${radiusKm} km`}
              action={
                <div className="flex flex-wrap gap-2">
                  <Link
                    to={`/district?state=${encodeURIComponent(selectedDistrict.state || "")}&district=${encodeURIComponent(selectedDistrict.district || "")}`}
                  >
                    <Button variant="secondary">District</Button>
                  </Link>
                  <Link to="/scan">
                    <Button variant="ghost">Scan</Button>
                  </Link>
                </div>
              }
            />
            <div className="min-h-0 flex-1 overflow-auto">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-card text-xs text-muted">
                  <tr className="border-b border-line/70">
                    <th className="px-3 py-2">Taluka</th>
                    <th className="px-3 py-2">Km</th>
                    <th className="px-3 py-2">Surplus</th>
                  </tr>
                </thead>
                <tbody>
                  {inRadius.talukas.slice(0, 40).map((t) => (
                    <tr
                      key={`${t.state}-${t.district}-${t.taluka}`}
                      className="border-b border-line/50"
                    >
                      <td className="px-3 py-2">
                        <div className="font-medium text-navy">{t.taluka}</div>
                        <div className="text-[11px] text-muted">{t.district}</div>
                      </td>
                      <td className="px-3 py-2 tabular">{fmt(t.distanceKm, 1)}</td>
                      <td className="px-3 py-2 tabular">{fmt(t.totalSurplusKtpa, 0)} KTPA</td>
                    </tr>
                  ))}
                  {!inRadius.talukas.length && (
                    <tr>
                      <td colSpan={3} className="px-3 py-8 text-center text-muted">
                        No talukas in this radius. Widen the radius or move the PIN.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
