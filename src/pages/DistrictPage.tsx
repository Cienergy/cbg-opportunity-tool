import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Download, MapPinned, Printer } from "lucide-react";
import { IndiaMap } from "../components/IndiaMap";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  Field,
  Input,
  PageIntro,
  Select,
  Stat,
} from "../components/ui";
import { useData } from "../lib/DataContext";
import {
  districtKey,
  fmt,
  plantsInDistrict,
  rankDistricts,
} from "../lib/feasibility";
import { buildGasCatchment } from "../lib/gasCatchment";
import { fetchAgroBundle, latestNdvi, type AgroBundle } from "../lib/liveData";
import { findDistrictInState, matchesState, type District } from "../lib/types";
import { useSite } from "../lib/SiteContext";
import { cn } from "../lib/utils";

const DistrictCharts = lazy(() =>
  import("../components/DistrictCharts").then((m) => ({ default: m.DistrictCharts }))
);

export function DistrictPage() {
  const { data, params, mode, loading, error, toggleCompare, compareIds } = useData();
  const { site, pinSite } = useSite();
  const [searchParams, setSearchParams] = useSearchParams();
  const openedWithDistrict = useRef(Boolean(searchParams.get("state") && searchParams.get("district")));
  const [query, setQuery] = useState("");
  const [stateFilter, setStateFilter] = useState("");
  const [agro, setAgro] = useState<AgroBundle | null>(null);
  const [agroLoading, setAgroLoading] = useState(false);
  const [latDraft, setLatDraft] = useState("");
  const [lonDraft, setLonDraft] = useState("");
  const [pinDraft, setPinDraft] = useState("");

  const states = useMemo(() => {
    if (!data) return [];
    return [...new Set(data.districts.map((d) => d.state).filter(Boolean))].sort() as string[];
  }, [data]);

  const selected = useMemo(() => {
    if (!data) return null;
    const state = searchParams.get("state");
    const district = searchParams.get("district");
    if (state && district) {
      return (
        findDistrictInState(data.districts, state, district) ||
        rankDistricts(
          data.districts.filter((d) => matchesState(d.state, state)),
          params,
          data.plants,
          mode
        )[0]?.d ||
        null
      );
    }
    if (state) {
      return (
        rankDistricts(
          data.districts.filter((d) => matchesState(d.state, state)),
          params,
          data.plants,
          mode
        )[0]?.d || null
      );
    }
    if (site?.state && site.district) {
      const fromSite = findDistrictInState(data.districts, site.state, site.district);
      if (fromSite) return fromSite;
    }
    return rankDistricts(data.districts, params, data.plants, mode)[0]?.d || data.districts[0] || null;
  }, [data, params, searchParams, mode, site]);

  // Keep URL + sidebar filter on the canonical district (fixes Scan → District spelling drift)
  useEffect(() => {
    if (!selected?.state || !selected.district) return;
    const urlState = searchParams.get("state") || "";
    const urlDistrict = searchParams.get("district") || "";
    const needsUrl =
      !matchesState(urlState, selected.state) ||
      urlDistrict.toLowerCase() !== selected.district.toLowerCase();
    if (needsUrl) {
      setSearchParams(
        { state: selected.state || "", district: selected.district || "" },
        { replace: true }
      );
    }
    if (!matchesState(stateFilter, selected.state)) {
      setStateFilter(selected.state || "");
    }
  }, [selected, searchParams, setSearchParams, stateFilter]);

  const publishDistrict = (d: District) => {
    if (d.lat == null || d.lon == null || !d.state || !d.district) return;
    const sameDistrict =
      site &&
      matchesState(site.state, d.state) &&
      site.district.toLowerCase() === d.district.toLowerCase();
    pinSite({
      state: d.state,
      district: d.district,
      lat: sameDistrict ? site.lat : d.lat,
      lon: sameDistrict ? site.lon : d.lon,
      radiusKm: site?.radiusKm || (mode === "pellet" ? 175 : 50),
      label: sameDistrict ? site.label : d.district,
      pin: sameDistrict ? site.pin : undefined,
      source: sameDistrict ? site.source : "district",
    });
  };

  useEffect(() => {
    if (!openedWithDistrict.current || !selected) return;
    publishDistrict(selected);
    // Publish only a district that arrived in the URL. Auto-ranked fallback stays local.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.state, selected?.district, selected?.lat, selected?.lon]);

  const selectDistrict = (d: District) => {
    setSearchParams({ state: d.state || "", district: d.district || "" });
    setQuery("");
    setStateFilter(d.state || "");
    publishDistrict(d);
  };

  const nearby = useMemo(() => {
    if (!data || !selected?.state) return [];
    return rankDistricts(
      data.districts.filter((d) => matchesState(d.state, selected.state) && d.district !== selected.district),
      params,
      data.plants,
      mode
    ).slice(0, 12);
  }, [data, selected, params, mode]);

  const catchment = useMemo(() => {
    if (!data || !selected) return null;
    return buildGasCatchment(selected, data.gas, nearby.map((n) => n.d), params.nearbyGaLimit ?? 8);
  }, [data, selected, nearby, params.nearbyGaLimit]);

  useEffect(() => {
    if (selected?.lat != null) setLatDraft(String(selected.lat));
    if (selected?.lon != null) setLonDraft(String(selected.lon));
  }, [selected?.district, selected?.lat, selected?.lon]);

  useEffect(() => {
    if (!selected?.lat || !selected?.lon) {
      setAgro(null);
      return;
    }
    let cancelled = false;
    setAgroLoading(true);
    fetchAgroBundle(selected.lat, selected.lon)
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
  }, [selected?.lat, selected?.lon, selected?.district]);

  const live = useMemo(
    () => ({
      ndviMean: latestNdvi(agro),
      soilMoisture: agro?.soil?.moisture ?? null,
      tempC: agro?.weather?.tempC ?? null,
    }),
    [agro]
  );

  const localPlants = useMemo(() => {
    if (!data || !selected) return [];
    return plantsInDistrict(data.plants, selected);
  }, [data, selected]);

  const searchHits = useMemo(() => {
    if (!data || query.trim().length < 2) return [];
    const q = query.trim().toLowerCase();
    return data.districts
      .filter((d) => {
        if (stateFilter && !matchesState(d.state, stateFilter)) return false;
        return (
          d.district?.toLowerCase().includes(q) ||
          d.state?.toLowerCase().includes(q) ||
          d.stateCode?.toLowerCase().includes(q)
        );
      })
      .slice(0, 12);
  }, [data, query, stateFilter]);

  const stateMetric = useMemo(() => {
    if (!data) return {};
    const m: Record<string, number> = {};
    for (const row of rankDistricts(data.districts, params, data.plants, mode)) {
      if (!row.d.state) continue;
      m[row.d.state] = Math.max(m[row.d.state] || 0, row.feasibility.score);
    }
    return m;
  }, [data, params, mode]);

  if (loading) return <div className="py-16 text-center text-muted">Loading district intelligence…</div>;
  if (error || !data || !selected || !catchment) {
    return <div className="py-16 text-center text-pass">{error || "No data"}</div>;
  }

  const gaRows = [...catchment.home, ...catchment.nearby];

  const locationHref = (() => {
    const lat = Number(latDraft);
    const lon = Number(lonDraft);
    const base = `/location?state=${encodeURIComponent(selected.state || "")}&district=${encodeURIComponent(selected.district || "")}`;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return base;
    const pin = pinDraft.trim() ? `&pin=${encodeURIComponent(pinDraft.trim())}` : "";
    return `${base}&lat=${lat}&lon=${lon}${pin}`;
  })();

  return (
    <div className="grid gap-4 lg:grid-cols-[280px_1fr] xl:grid-cols-[300px_1fr]">
      <aside className="no-print space-y-4">
        <Card>
          <CardHeader title="Find a district" />
          <CardBody className="space-y-3">
            <Field label="State">
              <Select value={stateFilter} onChange={(e) => setStateFilter(e.target.value)}>
                <option value="">All states</option>
                {states.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Search">
              <Input
                value={query}
                placeholder="e.g. Nashik, Ludhiana"
                onChange={(e) => setQuery(e.target.value)}
              />
            </Field>
            <div className="max-h-56 space-y-1 overflow-auto">
              {(searchHits.length
                ? searchHits
                : stateFilter
                  ? data.districts
                      .filter((d) => matchesState(d.state, stateFilter))
                      .sort((a, b) => b.currentDemandTpd - a.currentDemandTpd)
                      .slice(0, 10)
                  : []
              ).map((d) => (
                <button
                  key={`${d.state}-${d.district}`}
                  type="button"
                  className={cn(
                    "w-full rounded-lg px-3 py-2 text-left hover:bg-canvas",
                    selected.district === d.district && selected.state === d.state && "bg-canvas"
                  )}
                  onClick={() => selectDistrict(d)}
                >
                  <div className="text-sm font-medium">{d.district}</div>
                  <div className="text-[11px] text-muted">
                    {d.state} · {fmt(d.currentDemandTpd, 1)} TPD
                  </div>
                </button>
              ))}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Coordinates & PIN" subtitle="Jump to Location analysis" />
          <CardBody className="space-y-3">
            <Field label="Latitude">
              <Input
                value={latDraft}
                inputMode="decimal"
                placeholder="e.g. 22.3072"
                onChange={(e) => setLatDraft(e.target.value)}
              />
            </Field>
            <Field label="Longitude">
              <Input
                value={lonDraft}
                inputMode="decimal"
                placeholder="e.g. 73.1812"
                onChange={(e) => setLonDraft(e.target.value)}
              />
            </Field>
            <Field label="PIN">
              <Input
                value={pinDraft}
                placeholder="e.g. 390001"
                onChange={(e) => setPinDraft(e.target.value)}
              />
            </Field>
            <Link to={locationHref}>
              <Button variant="primary" className="w-full">
                <MapPinned className="h-4 w-4" /> Analyse Location PIN
              </Button>
            </Link>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="India map" subtitle="Click a state" />
          <CardBody>
            <IndiaMap
              height={280}
              selectedState={selected.state}
              metricByState={stateMetric}
              onSelectState={(s) => {
                setStateFilter(s || "");
                if (!s || !data) return;
                const top = rankDistricts(
                  data.districts.filter((d) => matchesState(d.state, s)),
                  params,
                  data.plants,
                  mode
                )[0]?.d;
                if (top) selectDistrict(top);
              }}
            />
          </CardBody>
        </Card>
      </aside>

      <section className="space-y-4 dossier-print">
        <PageIntro
          eyebrow="District data"
          title={selected.district}
          body={<>{selected.state}</>}
          action={
            <div className="no-print flex flex-wrap gap-2">
              <Button
                variant="ghost"
                onClick={() => toggleCompare(districtKey(selected.state, selected.district))}
              >
                {compareIds.includes(districtKey(selected.state, selected.district))
                  ? "In compare"
                  : "Add to compare"}
              </Button>
              <Button variant="secondary" onClick={() => window.print()}>
                <Printer className="h-4 w-4" /> PDF memo
              </Button>
              <Link to={locationHref}>
                <Button variant="primary">
                  <MapPinned className="h-4 w-4" /> Location PIN
                </Button>
              </Link>
            </div>
          }
        />
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <span className="rounded-lg border border-line/80 px-2.5 py-1 text-xs text-muted">
            {mode === "pellet" ? "Pellets" : "CBG"}
          </span>
          {selected.gobardhanEligible != null && (
            <span
              className={cn(
                "rounded-lg px-2.5 py-1 text-xs font-medium",
                selected.gobardhanEligible ? "bg-invest-bg text-invest" : "bg-pass-bg text-pass"
              )}
            >
              GOBARdhan · {selected.gobardhanEligible ? "Eligible" : "MSW guardrail"}
            </span>
          )}
          {selected.bhuvanBadge && selected.bhuvanBadge !== "unknown" && (
            <span className="rounded-lg border border-line/80 px-2.5 py-1 text-xs text-muted">
              Bhuvan/DES · {selected.bhuvanBadge}
            </span>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <Stat
            label="Coordinates"
            value={
              selected.lat != null && selected.lon != null
                ? `${fmt(selected.lat, 4)}, ${fmt(selected.lon, 4)}`
                : "—"
            }
            hint="District centre (lat, lon)"
          />
          <Stat label="Agro surplus" value={`${fmt(selected.agroSurplusKtpa || selected.netSurplusKtpa, 0)} KTPA`} />
          <Stat
            label={mode === "pellet" ? "Pellet competition" : "CBG competition"}
            value={
              mode === "pellet"
                ? `${selected.pelletUnitCount || 0} units`
                : `${selected.plantCount} plants`
            }
            hint={
              mode === "pellet"
                ? `${selected.closedPlantCount || 0} closed · ${fmt(selected.pelletCapacityTpd, 0)} TPD`
                : `${localPlants.filter((p) => /functional|completed/i.test(p.status || "")).length} live`
            }
          />
          <Stat
            label="Pipeline"
            value={selected.pipelineDistanceKm != null ? `${fmt(selected.pipelineDistanceKm, 0)} km` : "—"}
          />
        </div>

        <Card>
          <CardHeader
            title="Live cultivation signals"
            subtitle={
              agroLoading
                ? "Loading Agromonitoring…"
                : agro?.sample
                  ? "Sample signals (API key unbound on this host)"
                  : agro?.ok
                    ? "Agromonitoring NDVI · soil · weather"
                    : "Live feed unavailable — using district residue data"
            }
          />
          <CardBody className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
          </CardBody>
        </Card>

        <Suspense
          fallback={
            <div className="rounded-2xl border border-line/70 bg-card/80 px-4 py-10 text-center text-sm text-muted">
              Loading charts…
            </div>
          }
        >
          <DistrictCharts
            district={selected}
            catchment={catchment}
            plants={localPlants}
            mode={mode}
          />
        </Suspense>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader
              title={mode === "pellet" ? "Pellet / briquette units" : "Local CBG plants"}
              subtitle={
                mode === "pellet"
                  ? `${selected.pelletUnitCount || 0} active · ${selected.closedPlantCount || 0} closed`
                  : `${localPlants.length} in district`
              }
            />
            <div className="max-h-64 overflow-auto">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-white text-xs text-muted">
                  <tr className="border-b border-line">
                    <th className="px-3 py-2">{mode === "pellet" ? "Unit" : "Plant"}</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">TPD</th>
                  </tr>
                </thead>
                <tbody>
                  {mode === "pellet"
                    ? (data.pelletUnits || [])
                        .filter(
                          (p) =>
                            matchesState(p.state, selected.state) &&
                            p.district?.toLowerCase() === selected.district?.toLowerCase()
                        )
                        .slice(0, 40)
                        .map((p, i) => (
                          <tr key={`${p.company}-${i}`} className="border-b border-line/70">
                            <td className="px-3 py-2">{p.company || "—"}</td>
                            <td className="px-3 py-2 text-xs text-muted">{p.status || "operating"}</td>
                            <td className="px-3 py-2 tabular">{fmt(p.capacityTpd, 0)}</td>
                          </tr>
                        ))
                    : localPlants.slice(0, 40).map((p) => (
                    <tr key={`${p.projectId}-${p.plantName}`} className="border-b border-line/70">
                      <td className="px-3 py-2">{p.plantName}</td>
                      <td className="px-3 py-2 text-xs text-muted">{p.status}</td>
                      <td className="px-3 py-2 tabular">{fmt(p.capacityTpd, 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card>
            <CardHeader
              title={mode === "pellet" ? "Industrial anchors" : "Offtake GAs"}
              subtitle={
                mode === "pellet"
                  ? `${selected.sugarMillCount || 0} sugar mills · ${selected.sawmillCount || 0} sawmills`
                  : "Home + nearby"
              }
            />
            <div className="max-h-64 overflow-auto">
              {mode === "pellet" ? (
                <div className="space-y-2 p-3 text-sm">
                  <div className="flex justify-between rounded-lg bg-canvas px-3 py-2">
                    <span className="text-muted">Sugar mills</span>
                    <span className="tabular font-semibold">{selected.sugarMillCount || 0}</span>
                  </div>
                  <div className="flex justify-between rounded-lg bg-canvas px-3 py-2">
                    <span className="text-muted">Sawmills</span>
                    <span className="tabular font-semibold">{selected.sawmillCount || 0}</span>
                  </div>
                  <div className="flex justify-between rounded-lg bg-canvas px-3 py-2">
                    <span className="text-muted">Sawdust</span>
                    <span className="tabular font-semibold">
                      {fmt(selected.sawdustKtpa, 0)} KTPA
                    </span>
                  </div>
                  <div className="flex justify-between rounded-lg bg-canvas px-3 py-2">
                    <span className="text-muted">Bagasse</span>
                    <span className="tabular font-semibold">
                      {fmt(selected.bagasseKtpa, 0)} KTPA
                    </span>
                  </div>
                </div>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 bg-white text-xs text-muted">
                    <tr className="border-b border-line">
                      <th className="px-3 py-2">Role</th>
                      <th className="px-3 py-2">GA</th>
                      <th className="px-3 py-2">Demand</th>
                    </tr>
                  </thead>
                  <tbody>
                    {gaRows.slice(0, 40).map((row) => (
                      <tr key={`${row.role}-${row.ga.gaId}`} className="border-b border-line/70">
                        <td className="px-3 py-2 text-xs uppercase text-muted">{row.role}</td>
                        <td className="px-3 py-2">
                          <Link
                            className="text-navy-2 hover:underline"
                            to={`/ga?ga=${encodeURIComponent(String(row.ga.gaId || ""))}`}
                          >
                            {row.ga.area}
                          </Link>
                        </td>
                        <td className="px-3 py-2 tabular">
                          {fmt(row.ga.currentDemandTpd, 1)} TPD
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </Card>
        </div>

        <div className="print-only rounded-xl border border-line p-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Download className="h-4 w-4" /> Site memo
          </div>
          <p className="mt-2 text-sm text-muted">
            {selected.district}, {selected.state} · Mode {mode.toUpperCase()}
          </p>
        </div>
      </section>
    </div>
  );
}
