import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";
import {
  KpiStrip,
  MapDrawer,
  MapInspector,
  MapLegend,
  MapStage,
  PanelSection,
  ScoreRing,
  StatTile,
} from "../components/MapStage";
import { PointsMap, type MapPoint, type StateShading } from "../components/PointsMap";
import { Button, Select } from "../components/ui";
import { useData } from "../lib/DataContext";
import { fmt, rankGas } from "../lib/feasibility";
import { gaCoversDistrict, sameStateGa } from "../lib/gasCatchment";
import { SCAN_FIT_COLORS } from "../lib/scanLocations";
import { matchesState, type District, type GA } from "../lib/types";
import { DESKTOP_QUERY, matchesMedia, useMediaQuery } from "../lib/useMediaQuery";
import { cn } from "../lib/utils";

type Located = { district: District; lat: number; lon: number };

const LEVEL_CHIP = {
  high: "bg-invest-bg text-invest",
  med: "bg-[#f1ecd2] text-[#7a6a1f]",
  low: "bg-mist text-muted",
} as const;

function gaKey(g: GA) {
  return String(g.gaId || g.area || "");
}

function shortArea(area: string | null) {
  const head = (area || "GA").replace(/\s+/g, " ").split(/\s+including\b|[(,]/i)[0].trim();
  return head.length > 30 ? `${head.slice(0, 29)}…` : head;
}

function inState(g: GA, state: string) {
  return matchesState(g.state, state) || (g.state || "").includes(state);
}

function suitabilityHref(d: District) {
  return `/suitability/feedstock?state=${encodeURIComponent(d.state || "")}&district=${encodeURIComponent(d.district || "")}`;
}

export function GaPage() {
  const { data, params, loading, error } = useData();
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [stateFilter, setStateFilter] = useState("");
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(() => matchesMedia(DESKTOP_QUERY));
  const [inspectorOpen, setInspectorOpen] = useState(() => matchesMedia(DESKTOP_QUERY));
  const isDesktop = useMediaQuery(DESKTOP_QUERY);

  const ranked = useMemo(() => (data ? rankGas(data.gas, params) : []), [data, params]);

  const selectedId = searchParams.get("ga");
  const selected = useMemo(() => {
    if (!ranked.length) return null;
    if (selectedId) return ranked.find((r) => gaKey(r.g) === selectedId) || null;
    return ranked[0];
  }, [ranked, selectedId]);

  useEffect(() => {
    if (!selected || selectedId) return;
    setSearchParams({ ga: gaKey(selected.g) }, { replace: true });
  }, [selected, selectedId, setSearchParams]);

  // Districts carry coordinates directly or through their talukas; many do not have either.
  const districtCoords = useMemo(() => {
    const out = new Map<District, { lat: number; lon: number }>();
    if (!data) return out;
    const sums = new Map<string, { lat: number; lon: number; n: number }>();
    for (const t of data.talukas || []) {
      if (t.lat == null || t.lon == null) continue;
      const k = `${t.state}|${t.district}`.toLowerCase();
      const s = sums.get(k) || { lat: 0, lon: 0, n: 0 };
      s.lat += t.lat;
      s.lon += t.lon;
      s.n += 1;
      sums.set(k, s);
    }
    for (const d of data.districts) {
      if (d.lat != null && d.lon != null) {
        out.set(d, { lat: d.lat, lon: d.lon });
        continue;
      }
      const s = sums.get(`${d.state}|${d.district}`.toLowerCase());
      if (s) out.set(d, { lat: s.lat / s.n, lon: s.lon / s.n });
    }
    return out;
  }, [data]);

  const coveredFor = useCallback(
    (g: GA) =>
      data
        ? data.districts
            .filter((d) => gaCoversDistrict(g.area, d.district) && sameStateGa(g, d.state))
            .sort((a, b) => b.currentDemandTpd - a.currentDemandTpd)
        : [],
    [data]
  );

  const located = useMemo(() => {
    const out = new Map<string, Located[]>();
    for (const r of ranked) {
      const rows: Located[] = [];
      for (const d of coveredFor(r.g)) {
        const c = districtCoords.get(d);
        if (c) rows.push({ district: d, ...c });
      }
      out.set(gaKey(r.g), rows);
    }
    return out;
  }, [ranked, coveredFor, districtCoords]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ranked.filter((r) => {
      if (stateFilter && !inState(r.g, stateFilter)) return false;
      if (!q) return true;
      const g = r.g;
      return [g.area, g.gaId, g.entity, g.state].some((v) => v?.toLowerCase().includes(q));
    });
  }, [ranked, query, stateFilter]);

  const points = useMemo<MapPoint[]>(() => {
    const maxDemand = Math.max(1, ...visible.map((r) => r.g.currentDemandTpd || 0));
    return visible.flatMap((r) => {
      const rows = located.get(gaKey(r.g)) || [];
      if (!rows.length) return [];
      const lat = rows.reduce((s, x) => s + x.lat, 0) / rows.length;
      const lon = rows.reduce((s, x) => s + x.lon, 0) / rows.length;
      const size = 4.5 + Math.sqrt((r.g.currentDemandTpd || 0) / maxDemand) * 9;
      return [
        {
          id: gaKey(r.g),
          lat,
          lon,
          color: SCAN_FIT_COLORS[r.feasibility.band],
          size,
          label: shortArea(r.g.area),
          hoverLabel: `${shortArea(r.g.area)} · ${r.feasibility.score}`,
        },
      ];
    });
  }, [visible, located]);

  const stateShading = useMemo<StateShading>(() => {
    const metricByState: Record<string, number> = {};
    for (const r of ranked) {
      if (!r.g.state) continue;
      metricByState[r.g.state] = Math.max(metricByState[r.g.state] || 0, r.feasibility.score);
    }
    return {
      metricByState,
      selectedState: stateFilter || null,
      onStateClick: (s) => {
        setStateFilter((prev) => (prev && matchesState(prev, s) ? "" : s));
        setDrawerOpen(true);
      },
    };
  }, [ranked, stateFilter]);

  const states = useMemo(
    () => (data ? ([...new Set(data.gas.map((g) => g.state).filter(Boolean))].sort() as string[]) : []),
    [data]
  );

  const selectGa = useCallback(
    (id: string) => {
      setSearchParams({ ga: id });
      setInspectorOpen(true);
      if (!matchesMedia(DESKTOP_QUERY)) setDrawerOpen(false);
    },
    [setSearchParams]
  );
  const closeInspector = useCallback(() => setInspectorOpen(false), []);

  if (loading) return <div className="py-16 text-center text-muted">Loading GAs…</div>;
  if (error || !data || !selected) {
    return <div className="py-16 text-center text-pass">{error || "No data"}</div>;
  }

  const sel = selected.g;
  const selKey = gaKey(sel);
  const selRows = located.get(selKey) || [];
  const covered = coveredFor(sel);
  const rank = ranked.findIndex((r) => gaKey(r.g) === selKey) + 1;
  const unmapped = visible.length - points.length;
  const inspectorShown = inspectorOpen;
  const focus: [number, number][] = selRows.length
    ? selRows.map((r) => [r.lon, r.lat])
    : points.map((p) => [p.lon, p.lat]);
  const focusKey = selRows.length ? `ga:${selKey}` : `all:${stateFilter}:${points.length}`;
  const mapInset = isDesktop
    ? { top: 56, left: drawerOpen ? 352 : 56, right: inspectorShown ? 372 : 0 }
    : { top: 56, bottom: 48 };
  const demandNow = visible.reduce((s, r) => s + (r.g.currentDemandTpd || 0), 0);
  const growing = visible.filter((r) => (r.g.futureDemandTpd || 0) > (r.g.currentDemandTpd || 0)).length;
  const highFit = visible.filter((r) => r.feasibility.band === "high").length;

  return (
    <div className="space-y-4">
      <MapStage>
        <div className="absolute inset-0">
          <PointsMap
            points={points}
            marks={selRows}
            states={stateShading}
            selectedId={selKey}
            highlightId={hoverId}
            onSelect={selectGa}
            onHover={setHoverId}
            focus={focus}
            focusKey={focusKey}
            maxZoom={6.5}
            inset={mapInset}
          />
        </div>

        <KpiStrip
          className={cn(isDesktop && drawerOpen && "lg:left-[364px]", isDesktop && !drawerOpen && "lg:left-[68px]")}
          items={[
            { label: stateFilter ? `GAs · ${stateFilter}` : "Gas areas", value: fmt(visible.length, 0) },
            { label: "High fit", value: fmt(highFit, 0) },
            { label: "Demand now", value: `${fmt(demandNow, 0)} TPD` },
            { label: "Growing by year 5", value: `${fmt(growing, 0)} GAs` },
          ]}
        />

        <MapDrawer
          open={drawerOpen}
          onOpenChange={setDrawerOpen}
          title="Gas areas"
          triggerLabel={`Gas areas · ${visible.length}`}
        >
          <PanelSection>
            <label className="relative block">
              <span className="sr-only">Search gas areas</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="GA area, ID or entity"
                className="h-10 w-full rounded-xl border border-line bg-white pl-9 pr-3 text-sm text-navy outline-none focus:border-leaf"
              />
            </label>
            <label className="mt-2 block">
              <span className="sr-only">State</span>
              <Select value={stateFilter} onChange={(e) => setStateFilter(e.target.value)}>
                <option value="">All states</option>
                {states.map((s) => (
                  <option key={s} value={s}>
                    {s.replace(/\r?\n/g, " ")}
                  </option>
                ))}
              </Select>
            </label>
            <p className="mt-2 text-[11px] text-muted">
              Click a state to filter.
              {unmapped > 0 ? ` ${unmapped} of these GAs have no mapped district and show in the list only.` : ""}
            </p>
          </PanelSection>
          <PanelSection title={`Ranked by fit · ${visible.length}`}>
            <ul className="-mx-2">
              {visible.slice(0, 120).map((r, i) => {
                const id = gaKey(r.g);
                const active = id === selKey;
                return (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={() => selectGa(id)}
                      onMouseEnter={() => setHoverId(id)}
                      onMouseLeave={() => setHoverId(null)}
                      aria-current={active ? "true" : undefined}
                      className={cn(
                        "grid w-full grid-cols-[22px_1fr_auto_auto] items-center gap-2 rounded-xl px-2 py-2 text-left transition",
                        active ? "bg-mist ring-1 ring-leaf/40" : hoverId === id ? "bg-mist/70" : "hover:bg-mist/60"
                      )}
                    >
                      <span className="text-[11px] tabular text-muted">{i + 1}</span>
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-semibold text-navy">{r.g.area}</span>
                        <span className="block truncate text-[11px] text-muted">
                          {(r.g.state || "").replace(/\r?\n/g, " ")} · {r.g.entity}
                        </span>
                      </span>
                      <span className="text-right text-[11.5px] tabular text-navy">
                        {fmt(r.g.currentDemandTpd, 1)}
                        <span className="block text-[10.5px] text-muted">TPD</span>
                      </span>
                      <span
                        className={cn(
                          "justify-self-end rounded-full px-2 py-0.5 text-xs font-bold tabular",
                          LEVEL_CHIP[r.feasibility.band]
                        )}
                      >
                        {r.feasibility.score}
                      </span>
                    </button>
                  </li>
                );
              })}
              {!visible.length ? (
                <li className="px-2 py-6 text-center text-xs text-muted">No gas areas match.</li>
              ) : null}
            </ul>
          </PanelSection>
        </MapDrawer>

        <MapLegend
          className={drawerOpen ? "lg:left-[364px]" : "lg:left-[68px]"}
          items={[
            { label: "High fit", swatch: <i className="h-2.5 w-2.5 rounded-full" style={{ background: SCAN_FIT_COLORS.high }} /> },
            { label: "Medium", swatch: <i className="h-2.5 w-2.5 rounded-full" style={{ background: SCAN_FIT_COLORS.med }} /> },
            { label: "Low", swatch: <i className="h-2.5 w-2.5 rounded-full" style={{ background: SCAN_FIT_COLORS.low }} /> },
            { label: "Dot size = demand now", swatch: <i className="h-3 w-3 rounded-full border border-muted" /> },
            { label: "Covered district", swatch: <i className="h-2.5 w-2.5 rounded-full border-[1.5px] border-navy bg-white" /> },
            { label: "State shade = best GA score", swatch: <i className="h-2.5 w-4 rounded-sm bg-[#93bca0]" /> },
          ]}
        />

        <MapInspector
          open={inspectorShown}
          onClose={closeInspector}
          eyebrow={`Rank ${rank} of ${ranked.length}`}
          lead={<ScoreRing score={selected.feasibility.score} band={selected.feasibility.band} />}
          title={sel.area || "Gas area"}
          meta={`${(sel.state || "").replace(/\r?\n/g, " ")} · ${sel.entity || "—"}`}
          footer={
            <>
              <Link to={`/scan?state=${encodeURIComponent(covered[0]?.state || sel.state || "")}`} className="flex-1">
                <Button variant="secondary" className="w-full rounded-full">
                  Scan this state
                </Button>
              </Link>
              {covered[0] ? (
                <Link to={suitabilityHref(covered[0])} className="flex-1">
                  <Button variant="primary" className="w-full rounded-full bg-navy hover:bg-navy-2">
                    Open {covered[0].district}
                  </Button>
                </Link>
              ) : null}
            </>
          }
        >
          <PanelSection>
            <p className="text-xs text-muted">{selected.feasibility.summary}</p>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <StatTile label="Demand now" value={fmt(sel.currentDemandTpd, 1)} unit="TPD" />
              <StatTile
                label="In 5 years"
                value={sel.futureDemandTpd > 0 ? fmt(sel.futureDemandTpd, 1) : "—"}
                unit={sel.futureDemandTpd > 0 ? "TPD" : "not listed"}
              />
              <StatTile label="Biomass" value={fmt(sel.netSurplusKtpa, 0)} unit="KTPA net surplus" />
              <StatTile
                label="CBG plants"
                value={String(sel.plantCount)}
                unit={`${sel.functionalCompleted} running · ${sel.underConstruction} building`}
              />
            </div>
          </PanelSection>
          <PanelSection title="Fit by pillar">
            <ul className="space-y-2">
              {selected.feasibility.pillars.map((p) => (
                <li key={p.id} className="flex items-start justify-between gap-3 text-[12.5px]">
                  <span className="min-w-0">
                    <span className="font-semibold text-navy">{p.label}</span>
                    <span className="block text-[11px] text-muted">
                      {p.headline} · {p.detail}
                    </span>
                  </span>
                  <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-bold uppercase", LEVEL_CHIP[p.level])}>
                    {p.level === "med" ? "Medium" : p.level}
                  </span>
                </li>
              ))}
            </ul>
          </PanelSection>
          <PanelSection title={`Covered districts · ${covered.length}`}>
            {covered.length ? (
              <ul>
                {covered.slice(0, 24).map((d) => (
                  <li
                    key={`${d.state}-${d.district}`}
                    className="flex items-center justify-between gap-3 border-b border-dashed border-line/80 py-1.5 text-[12.5px] last:border-b-0"
                  >
                    <span className="min-w-0">
                      <span className="text-navy">{d.district}</span>
                      <span className="block text-[10.5px] text-muted">
                        {fmt(d.currentDemandTpd, 1)} TPD · {fmt(d.netSurplusKtpa, 0)} KTPA
                        {districtCoords.has(d) ? "" : " · not on map"}
                      </span>
                    </span>
                    <Link to={suitabilityHref(d)} className="shrink-0 text-xs font-semibold text-leaf hover:underline">
                      Suitability
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted">No district name matches this GA's area text.</p>
            )}
          </PanelSection>
        </MapInspector>
      </MapStage>
    </div>
  );
}
