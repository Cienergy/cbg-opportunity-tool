import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { LocationMap } from "../components/LocationMap";
import { MapLayerPanel } from "../components/MapLayerPanel";
import {
  Button,
  CapsBadge,
  Card,
  CardBody,
  CardHeader,
  Field,
  Input,
  LevelPill,
  PageIntro,
  Select,
  Stat,
} from "../components/ui";
import { useData } from "../lib/DataContext";
import { useSite } from "../lib/SiteContext";
import type { BasemapId } from "../lib/basemaps";
import { bhuvanLulcForState } from "../lib/bhuvanLayers";
import { fetchAgroBundle, latestNdvi, type AgroBundle } from "../lib/liveData";
import { renderCatchmentMap } from "../lib/catchmentMap";
import { buildCbgDpr } from "../lib/cbgDpr";
import { downloadDocx } from "../lib/docxExport";
import { buildLocationCatchment, dominantCrop } from "../lib/locationCatchment";
import { useInventory } from "../lib/plantInventory";
import { findDistrictInState, matchesState, type District, type Taluka } from "../lib/types";
import type { MapMarker } from "../components/LocationMap";
import { cn, fmt } from "../lib/utils";

export function LocationPage() {
  const { data, params, mode, loading, error } = useData();
  const { site, setSite } = useSite();
  const { inventory } = useInventory();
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
  const [layersOpen, setLayersOpen] = useState(false);
  const [layers, setLayers] = useState({
    feedstock: true,
    competition: true,
    gasDemand: true,
    napier: false,
    bhuvan: false,
  });
  const [agro, setAgro] = useState<AgroBundle | null>(null);
  const [agroLoading, setAgroLoading] = useState(false);
  const [activeFactor, setActiveFactor] = useState("cultivation");
  const [exporting, setExporting] = useState(false);

  const state = searchParams.get("state") || "";
  const district = searchParams.get("district") || "";
  const pinLat = searchParams.get("lat");
  const pinLon = searchParams.get("lon");
  const pinLabel = searchParams.get("pin") || "";

  // Reopen the shared site when Location is opened without its own URL selection.
  useEffect(() => {
    if (state || district || pinLat || pinLon || pinLabel || searchParams.get("radius")) return;
    if (!site) return;
    const next = new URLSearchParams();
    next.set("state", site.state);
    next.set("district", site.district);
    next.set("lat", String(site.lat));
    next.set("lon", String(site.lon));
    next.set("radius", String(site.radiusKm));
    if (site.pin) next.set("pin", site.pin);
    setSearchParams(next, { replace: true });
  }, [state, district, pinLat, pinLon, pinLabel, searchParams, site, setSearchParams]);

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
        label: pinDraft.trim() ? `PIN ${pinDraft.trim()}` : selectedDistrict?.district || "Selected point",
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

  useEffect(() => {
    let cancelled = false;
    setAgroLoading(true);
    fetchAgroBundle(center.lat, center.lon)
      .then((b) => {
        if (!cancelled) setAgro(b);
      })
      .catch(() => {
        if (!cancelled) setAgro(null);
      })
      .finally(() => {
        if (!cancelled) setAgroLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [center.lat, center.lon]);

  const live = useMemo(
    () => ({
      ndviMean: latestNdvi(agro),
      soilMoisture: agro?.soil?.moisture ?? null,
      tempC: agro?.weather?.tempC ?? null,
    }),
    [agro]
  );

  const districtPoints = useMemo(() => districtPointMap(data?.districts || [], data?.talukas || []), [data]);

  const catchment = useMemo(() => {
    if (!data || !selectedDistrict) return null;
    return buildLocationCatchment({
      center,
      radiusKm,
      talukas: data.talukas || [],
      districts: data.districts,
      plants: data.plants,
      pellets: data.pelletUnits || [],
      closed: data.closedPlants || [],
      mills: data.sugarMills || [],
      sawmills: data.sawmills || [],
      host: selectedDistrict,
      params,
      mode,
      live,
    });
  }, [data, selectedDistrict, center, radiusKm, params, mode, live]);

  // Publish the active Location centre so Technology Selection and Finance use this catchment.
  useEffect(() => {
    if (!selectedDistrict) return;
    const explicit = Boolean(
      state || district || pinLat || pinLon || pinLabel || searchParams.get("radius")
    );
    if (!explicit) return;
    if (!Number.isFinite(center.lat) || !Number.isFinite(center.lon)) return;
    setSite({
      state: selectedDistrict.state || state,
      district: selectedDistrict.district || district,
      lat: center.lat,
      lon: center.lon,
      radiusKm,
      label: pinLabel ? `PIN ${pinLabel}` : selectedDistrict.district || center.label,
      pin: pinLabel || undefined,
      source: "location",
    });
  }, [
    selectedDistrict,
    state,
    district,
    pinLat,
    pinLon,
    pinLabel,
    searchParams,
    center.lat,
    center.lon,
    center.label,
    radiusKm,
    setSite,
  ]);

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
  if (error || !data || !selectedDistrict || !catchment) {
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
  const activeCaps = catchment.caps.factors.find((f) => f.id === activeFactor) || catchment.caps.factors[0];
  const competitorHint = isPellet
    ? `${catchment.pellets.length} units · ${catchment.closed.length} closed`
    : `${catchment.plants.length} plants in ${catchment.districtsHit.length} nearby districts`;
  const competitionPlants: MapMarker[] =
    layers.competition && !isPellet
      ? catchment.plants.flatMap((plant, index) => {
          const point = districtPoints.get(districtKey(plant.state, plant.district));
          if (!point) return [];
          const angle = (index % 8) * (Math.PI / 4);
          const step = 0.035 + (index % 3) * 0.012;
          return [
            {
              lat: point.lat + Math.sin(angle) * step,
              lon: point.lon + Math.cos(angle) * step,
              label: `${plant.plantName || "CBG plant"} · ${plant.viaDistrict}`,
            },
          ];
        })
      : [];
  const demandMarkers: MapMarker[] = layers.gasDemand
    ? catchment.districtsHit.flatMap((row) => {
        const point = districtPoints.get(districtKey(row.state, row.district));
        if (!point || !(row.currentDemandTpd > 0)) return [];
        return [
          {
            lat: point.lat,
            lon: point.lon,
            weight: row.currentDemandTpd,
            label: `${row.district} · ${row.currentDemandTpd.toFixed(1)} TPD gas demand`,
          },
        ];
      })
    : [];

  return (
    <div className="space-y-4">
      <PageIntro
        eyebrow="Analyse a point"
        title="Location"
        body={
          <>
            Drop a PIN or enter coordinates, set the radius, and read crop surplus, other biomass,
            competitors, and cultivation suitability around that point for{" "}
            <span className="font-semibold text-navy">{modeLabel}</span>.
          </>
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              disabled={exporting}
              onClick={() => {
                if (!data || !selectedDistrict || exporting) return;
                setExporting(true);
                void (async () => {
                  try {
                    let map = null;
                    try {
                      map = await renderCatchmentMap({
                        lat: center.lat,
                        lon: center.lon,
                        radiusKm,
                        talukas: catchment.talukas.map((taluka) => ({
                          lat: taluka.lat,
                          lon: taluka.lon,
                          label: taluka.taluka || taluka.district || "Taluka",
                          surplusKtpa: (taluka.totalSurplusT || 0) / 1000,
                        })),
                        plants: catchment.plants.map((plant) => ({
                          lat: plant.lat ?? null,
                          lon: plant.lon ?? null,
                          label: plant.plantName || plant.entityName || "CBG plant",
                        })),
                      });
                    } catch {
                      map = null;
                    }
                    const exported = buildCbgDpr({
                      data,
                      params,
                      site: {
                        state: selectedDistrict.state || activeState,
                        district: selectedDistrict.district || district,
                        lat: center.lat,
                        lon: center.lon,
                        radiusKm,
                        label: center.label,
                        pin: pinDraft.trim() || undefined,
                        source: "location",
                      },
                      district: selectedDistrict,
                      pin: pinDraft.trim() || undefined,
                      inv: inventory,
                      live: {
                        ndviMean: live.ndviMean,
                        soilMoisture: live.soilMoisture,
                        tempC: live.tempC,
                        weather: agro?.weather?.description || null,
                      },
                      map,
                    });
                    await downloadDocx(exported.filename, exported.blocks);
                  } finally {
                    setExporting(false);
                  }
                })();
              }}
            >
              {exporting ? "Preparing DPR…" : "Export CBG DPR"}
            </Button>
            <CapsBadge band={catchment.band} score={catchment.score} />
          </div>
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

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line/70 bg-card/80 px-3 py-2 text-sm">
        {(
          [
            ["feedstock", "Feedstock"],
            ["competition", "Competition"],
            ["gasDemand", "Gas Demand"],
            ["napier", "Napier/Cultivation"],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="flex items-center gap-2 font-medium text-navy">
            <input
              type="checkbox"
              checked={layers[key]}
              onChange={(e) => setLayers((prev) => ({ ...prev, [key]: e.target.checked }))}
            />
            {label}
          </label>
        ))}
        <span className="text-xs text-muted">Taluka Napier and crop production mark cultivation fit on the map.</span>
      </div>

      <div className="grid min-w-0 items-stretch gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.9fr)] xl:grid-cols-[minmax(0,1.45fr)_minmax(340px,0.85fr)]">
        <Card className="min-w-0 overflow-hidden lg:h-[min(72dvh,740px)]">
          <div className="relative h-[min(68dvh,560px)] min-h-[420px] w-full lg:h-full">
            <div className="absolute inset-0">
              <LocationMap
                center={center}
                radiusKm={radiusKm}
                talukas={layers.feedstock ? catchment.talukas : []}
                napierTalukas={layers.napier ? catchment.talukas : []}
                pellets={isPellet && layers.competition ? catchment.pellets : []}
                closed={isPellet && layers.competition ? catchment.closed : []}
                plants={competitionPlants}
                demand={demandMarkers}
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
              layers={layers}
              onLayers={(patch) => setLayers((l) => ({ ...l, ...patch }))}
            />
            <div className="pointer-events-none absolute bottom-3 left-3 z-10 max-w-sm rounded-xl border border-line/80 bg-card/95 px-3 py-2 text-xs text-navy shadow-[0_1px_0_rgba(20,36,26,0.05)] backdrop-blur">
              <div className="font-medium">{center.label}</div>
              <div className="tabular text-muted">
                {fmt(center.lat, 4)}° N · {fmt(center.lon, 4)}° E
              </div>
              <div className="mt-0.5 text-muted">
                {radiusKm} km · {catchment.talukas.length} talukas · {catchment.competitors}{" "}
                {isPellet ? "pellet units" : "CBG plants"}
              </div>
            </div>
          </div>
        </Card>

        <div className="flex min-h-0 min-w-0 flex-col gap-2 lg:h-[min(72dvh,740px)]">
          <div className="grid w-full shrink-0 grid-cols-2 gap-2 xl:grid-cols-4">
            <Stat label="Surplus" value={`${fmt(catchment.totalSurplusKtpa, 0)} KTPA`} />
            <Stat
              label="Top crop"
              value={catchment.topCrop?.label || "—"}
              hint={
                catchment.topCrop
                  ? `${fmt(catchment.topCrop.ktpa, 0)} KTPA · ${fmt(catchment.topCrop.share * 100, 0)}%`
                  : "No crop residue in radius"
              }
            />
            <Stat
              label={isPellet ? "Pellet units" : "CBG plants"}
              value={String(catchment.competitors)}
              hint={competitorHint}
            />
            <Stat
              label="Score"
              value={catchment.score}
              hint={catchment.band.toUpperCase()}
            />
          </div>

          <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <CardHeader
              title="Nearest talukas"
              subtitle={`Inside ${radiusKm} km · dominant residue`}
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
                    <th className="px-3 py-2">Top crop</th>
                  </tr>
                </thead>
                <tbody>
                  {catchment.talukas.slice(0, 40).map((t) => {
                    const top = dominantCrop(t);
                    return (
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
                        <td className="px-3 py-2 text-xs">
                          <div>{top.label}</div>
                          <div className="tabular text-muted">{fmt(top.ktpa, 1)} KTPA</div>
                        </td>
                      </tr>
                    );
                  })}
                  {!catchment.talukas.length && (
                    <tr>
                      <td colSpan={4} className="px-3 py-8 text-center text-muted">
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

      <Card>
        <CardHeader
          title={`Catchment · ${center.label}`}
          subtitle={`${selectedDistrict.district}, ${selectedDistrict.state} · ${radiusKm} km · ${catchment.summary}`}
          action={<CapsBadge band={catchment.band} score={catchment.score} />}
        />
        <CardBody className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Stat
              label="Coordinates"
              value={`${fmt(center.lat, 4)}, ${fmt(center.lon, 4)}`}
              hint={pinDraft.trim() ? `PIN ${pinDraft.trim()}` : "Map or Set PIN"}
            />
            <Stat
              label="Biomass in radius"
              value={`${fmt(catchment.totalSurplusKtpa, 0)} KTPA`}
              hint={`${catchment.talukas.length} talukas`}
            />
            <Stat
              label="Crop production"
              value={`${fmt(catchment.cropProductionKtpa, 0)} KTPA`}
              hint="Cultivation volume around PIN"
            />
            <Stat
              label={isPellet ? "Pellet competition" : "CBG competition"}
              value={String(catchment.competitors)}
              hint={competitorHint}
            />
            <Stat
              label="Pipeline"
              value={
                catchment.pipelineKm != null ? `${fmt(catchment.pipelineKm, 0)} km` : "—"
              }
              hint={selectedDistrict.pipelineName || selectedDistrict.pipelineType || "Host district"}
            />
            <Stat
              label={isPellet ? "Industrial biomass" : "Gas demand"}
              value={
                isPellet
                  ? `${fmt(catchment.industrialKtpa, 0)} KTPA`
                  : `${fmt(catchment.demandTpd, 1)} TPD`
              }
              hint={isPellet ? "Sawdust + bagasse + MSW + soy" : "Host district current demand"}
            />
          </div>

          <div>
            <div className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-muted">
              Crop residue in surplus
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {catchment.crops.map((c) => (
                <div key={c.id} className="rounded-xl border border-line/70 bg-white/55 px-3 py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-medium text-navy">{c.label}</div>
                    <div className="tabular text-sm font-semibold text-navy">
                      {fmt(c.ktpa, 1)} KTPA
                    </div>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-mist">
                    <div
                      className="h-full rounded-full bg-leaf"
                      style={{ width: `${Math.min(100, Math.max(0, c.share * 100))}%` }}
                    />
                  </div>
                  <div className="mt-1 text-[11px] text-muted">
                    {fmt(c.share * 100, 0)}% of catchment surplus
                    {catchment.topCrop?.id === c.id && c.ktpa > 0 ? " · leading crop" : ""}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-muted">
              Other biomass
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              <Stat label="Field crop residue" value={`${fmt(catchment.fieldCropKtpa, 0)} KTPA`} hint="Rice + wheat + maize + cotton" />
              <Stat label="Cane residue" value={`${fmt(catchment.caneKtpa, 0)} KTPA`} />
              <Stat label="Sawdust" value={`${fmt(catchment.sawdustKtpa, 1)} KTPA`} hint={`${catchment.sawmills.length} sawmills nearby`} />
              <Stat label="Bagasse" value={`${fmt(catchment.bagasseKtpa, 1)} KTPA`} hint={`${catchment.mills.length} sugar mills`} />
              <Stat label="MSW / OFMSW" value={`${fmt(catchment.mswKtpa, 1)} KTPA`} />
              <Stat label="Napier / energy crop" value={`${fmt(catchment.napierKtpa, 1)} KTPA`} />
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {catchment.checks.map((c) => (
              <div
                key={c.id}
                className={cn(
                  "flex items-start justify-between gap-2 rounded-lg border px-3 py-2 text-sm",
                  c.pass ? "border-invest/30 bg-invest-bg/40" : "border-line bg-canvas"
                )}
              >
                <div>
                  <div className="font-medium text-navy">{c.label}</div>
                  <div className="text-[11px] text-muted">Need {c.cutoff}</div>
                </div>
                <div className="tabular text-xs font-semibold">{c.value}</div>
              </div>
            ))}
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Cultivation suitability"
          subtitle={
            agroLoading
              ? "Loading Agromonitoring…"
              : agro?.sample
                ? "Sample live signals (API key unbound on this host)"
                : agro?.ok
                  ? "Agromonitoring NDVI · soil · weather at this PIN"
                  : "Live feed unavailable — using catchment crop and residue data"
          }
        />
        <CardBody className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="text-xs text-muted">NDVI mean</div>
              <div className="tabular text-lg font-semibold">{fmt(live.ndviMean, 2)}</div>
            </div>
            <div>
              <div className="text-xs text-muted">Soil moisture</div>
              <div className="tabular text-lg font-semibold">{fmt(live.soilMoisture, 3)}</div>
            </div>
            <div>
              <div className="text-xs text-muted">Temp</div>
              <div className="tabular text-lg font-semibold">
                {live.tempC != null ? `${fmt(live.tempC, 1)} °C` : "—"}
              </div>
            </div>
            <div>
              <div className="text-xs text-muted">Weather</div>
              <div className="text-sm font-semibold">{agro?.weather?.description || "—"}</div>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {catchment.caps.factors.map((p) => (
              <button
                key={p.id}
                type="button"
                className={cn(
                  "rounded-xl border border-line bg-card p-4 text-left transition hover:border-navy-2",
                  activeFactor === p.id && "border-navy-2 ring-1 ring-navy-2/30"
                )}
                onClick={() => setActiveFactor(p.id)}
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium uppercase tracking-wide text-muted">
                    {p.letter} · {p.label}
                  </span>
                  <LevelPill level={p.level} />
                </div>
                <div className="text-sm font-semibold text-navy">{p.headline}</div>
                <div className="mt-1 text-xs text-muted">{p.detail}</div>
              </button>
            ))}
          </div>

          {activeCaps && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {activeCaps.metrics.map((m) => (
                <div key={m.label}>
                  <div className="text-xs text-muted">{m.label}</div>
                  <div className="tabular text-sm font-semibold">{m.value}</div>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      <div className="grid gap-4">
        <Card>
          <CardHeader
            title={isPellet ? "Pellet / briquette competitors" : "CBG plant competitors"}
            subtitle={
              isPellet
                ? `${catchment.pellets.length} inside ${radiusKm} km · ${catchment.closed.length} closed`
                : `${catchment.plants.length} plants in districts touched by this radius (plants are not geocoded)`
            }
          />
          <div className="max-h-72 overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-card text-xs text-muted">
                <tr className="border-b border-line/70">
                  <th className="px-3 py-2">{isPellet ? "Unit" : "Plant"}</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">{isPellet ? "Km" : "District"}</th>
                  <th className="px-3 py-2">TPD</th>
                </tr>
              </thead>
              <tbody>
                {isPellet
                  ? catchment.pellets.slice(0, 40).map((p, i) => (
                      <tr key={`${p.company}-${i}`} className="border-b border-line/50">
                        <td className="px-3 py-2">
                          <div className="font-medium text-navy">{p.company || "Unit"}</div>
                          <div className="text-[11px] text-muted">
                            {p.taluka || p.place || p.district}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-xs">{p.status || "—"}</td>
                        <td className="px-3 py-2 tabular">{fmt(p.distanceKm, 1)}</td>
                        <td className="px-3 py-2 tabular">{fmt(p.capacityTpd, 0)}</td>
                      </tr>
                    ))
                  : catchment.plants.slice(0, 40).map((p, i) => (
                      <tr key={`${p.projectId || p.plantName}-${i}`} className="border-b border-line/50">
                        <td className="px-3 py-2">
                          <div className="font-medium text-navy">{p.plantName || p.entityName || "Plant"}</div>
                          <div className="text-[11px] text-muted">{p.block || p.district}</div>
                        </td>
                        <td className="px-3 py-2 text-xs">{p.status || "—"}</td>
                        <td className="px-3 py-2 text-xs">{p.viaDistrict}</td>
                        <td className="px-3 py-2 tabular">{fmt(p.capacityTpd, 0)}</td>
                      </tr>
                    ))}
                {!(isPellet ? catchment.pellets.length : catchment.plants.length) && (
                  <tr>
                    <td colSpan={4} className="px-3 py-8 text-center text-muted">
                      No {isPellet ? "pellet units" : "CBG plants"} in this catchment.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Mills and offtake nearby"
            subtitle={`${catchment.mills.length} sugar mills · ${catchment.sawmills.length} sawmills in touched districts`}
          />
          <div className="max-h-72 overflow-auto">
            <table className="w-full min-w-[420px] text-left text-sm">
              <thead className="sticky top-0 bg-card text-xs text-muted">
                <tr className="border-b border-line/70">
                  <th className="px-3 py-2">Facility</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Place</th>
                  <th className="px-3 py-2">Residue</th>
                </tr>
              </thead>
              <tbody>
                {catchment.mills.slice(0, 20).map((m, i) => (
                  <tr key={`mill-${m.factoryCode || i}`} className="border-b border-line/50">
                    <td className="max-w-[10rem] truncate px-3 py-2 font-medium text-navy" title={m.factory || m.shortName || ""}>
                      {m.factory || m.shortName}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs">Sugar mill</td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs">
                      {m.taluka || "—"}, {m.district}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 tabular text-xs">
                      {fmt((m.bagasseSurplusT || 0) / 1000, 1)} KTPA bagasse
                    </td>
                  </tr>
                ))}
                {catchment.sawmills.slice(0, 20).map((s, i) => (
                  <tr key={`saw-${s.sr || i}`} className="border-b border-line/50">
                    <td className="max-w-[10rem] truncate px-3 py-2 font-medium text-navy" title={s.name || ""}>
                      {s.name || "Sawmill"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs">Sawmill</td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs">
                      {s.taluka || "—"}, {s.district}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 tabular text-xs">
                      {fmt((s.recoverableSawdustT || s.sawdustGeneratedT || 0) / 1000, 1)} KTPA sawdust
                    </td>
                  </tr>
                ))}
                {!catchment.mills.length && !catchment.sawmills.length && (
                  <tr>
                    <td colSpan={4} className="px-3 py-8 text-center text-muted">
                      No sugar mills or sawmills mapped in districts touched by this radius.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}

function districtKey(state: string | null | undefined, district: string | null | undefined) {
  return `${(state || "").trim().toLowerCase()}|${(district || "").trim().toLowerCase().replace(/\s+/g, "")}`;
}

function districtPointMap(districts: District[], talukas: Taluka[]) {
  const buckets = new Map<string, { lat: number; lon: number; n: number }>();
  for (const taluka of talukas) {
    if (taluka.lat == null || taluka.lon == null || !taluka.district) continue;
    const key = districtKey(taluka.state, taluka.district);
    const prev = buckets.get(key) || { lat: 0, lon: 0, n: 0 };
    buckets.set(key, { lat: prev.lat + taluka.lat, lon: prev.lon + taluka.lon, n: prev.n + 1 });
  }
  const points = new Map<string, { lat: number; lon: number }>();
  for (const district of districts) {
    if (!district.district) continue;
    const key = districtKey(district.state, district.district);
    if (district.lat != null && district.lon != null) {
      points.set(key, { lat: district.lat, lon: district.lon });
      continue;
    }
    const bucket = buckets.get(key);
    if (bucket?.n) points.set(key, { lat: bucket.lat / bucket.n, lon: bucket.lon / bucket.n });
  }
  return points;
}
