import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { MapPin, MapPinned, SlidersHorizontal } from "lucide-react";
import {
  KpiStrip,
  MapDrawer,
  MapInspector,
  MapLegend,
  MapStage,
  PanelSection,
  StatTile,
  glass,
} from "../components/MapStage";
import { ScanMap } from "../components/ScanMap";
import { Button, Field, Input, Select } from "../components/ui";
import { useData } from "../lib/DataContext";
import {
  BIOMASS_OPTIONS,
  DEFAULT_SCAN_FILTERS,
  SCAN_FIT_COLORS,
  suggestTalukaLocations,
  type BiomassKind,
  type ScanFilters,
} from "../lib/scanLocations";
import { findDistrictInState } from "../lib/types";
import { siteId, useSite } from "../lib/SiteContext";
import { DESKTOP_QUERY, matchesMedia, useMediaQuery } from "../lib/useMediaQuery";
import { fmt, cn } from "../lib/utils";

export function ScannerPage() {
  const { data, params, mode, loading, error } = useData();
  const { site, pins, pinSite, unpinSite, setRadius } = useSite();
  const [searchParams] = useSearchParams();
  const [pinNote, setPinNote] = useState("");
  const [filters, setFilters] = useState<ScanFilters>({
    ...DEFAULT_SCAN_FILTERS,
    mode,
    radiusKm: site?.radiusKm || DEFAULT_SCAN_FILTERS.radiusKm,
    state: searchParams.get("state") || DEFAULT_SCAN_FILTERS.state,
    district: searchParams.get("district") || "",
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [latDraft, setLatDraft] = useState("");
  const [lonDraft, setLonDraft] = useState("");
  const [pinDraft, setPinDraft] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(() => matchesMedia(DESKTOP_QUERY));
  const [inspectorOpen, setInspectorOpen] = useState(() => matchesMedia(DESKTOP_QUERY));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const isDesktop = useMediaQuery(DESKTOP_QUERY);

  useEffect(() => {
    setFilters((f) => (f.mode === mode ? f : { ...f, mode }));
    setSelectedId(null);
  }, [mode]);

  const locationStates = useMemo(() => {
    if (!data?.talukas?.length) return [] as string[];
    return [...new Set(data.talukas.map((t) => t.state).filter(Boolean))].sort() as string[];
  }, [data]);

  useEffect(() => {
    if (!filters.state && locationStates.length) {
      setFilters((f) => ({ ...f, state: locationStates[0] }));
    }
  }, [locationStates, filters.state]);

  const districtsInState = useMemo(() => {
    if (!data) return [] as string[];
    return [
      ...new Set(
        (data.talukas || [])
          .filter((t) => t.state === filters.state)
          .map((t) => t.district)
          .filter(Boolean)
      ),
    ].sort() as string[];
  }, [data, filters.state]);

  const suggestions = useMemo(() => {
    if (!data?.talukas?.length) return [];
    return suggestTalukaLocations(
      data.talukas,
      data.districts,
      data.plants,
      data.pelletUnits || [],
      data.closedPlants || [],
      filters,
      params
    );
  }, [data, filters, params]);

  useEffect(() => {
    if (!suggestions.length) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !suggestions.some((s) => s.id === selectedId)) {
      setSelectedId(suggestions[0].id);
    }
  }, [suggestions, selectedId]);

  const selected = suggestions.find((s) => s.id === selectedId) || null;
  const isPellet = mode === "pellet";
  const sitesTitle = isPellet ? "Suitable talukas · pellets" : "Suitable talukas · CBG";
  const patch = <K extends keyof ScanFilters>(key: K, value: ScanFilters[K]) => {
    setFilters((f) => ({ ...f, [key]: value }));
  };

  const chooseTaluka = useCallback(
    (id: string) => {
      setSelectedId(id);
      setInspectorOpen(true);
      if (!isDesktop) setDrawerOpen(false);
    },
    [isDesktop]
  );
  const closeInspector = useCallback(() => setInspectorOpen(false), []);

  useEffect(() => {
    if (!site) return;
    setFilters((current) => (current.radiusKm === site.radiusKm ? current : { ...current, radiusKm: site.radiusKm }));
  }, [site?.radiusKm]);

  const selectedPin =
    selected?.taluka.lat != null && selected.taluka.lon != null
      ? pins.find(
          (pin) =>
            Math.abs(pin.lat - selected.taluka.lat!) < 0.0002 &&
            Math.abs(pin.lon - selected.taluka.lon!) < 0.0002
        ) || null
      : null;

  const pinSelected = () => {
    if (selectedPin) {
      unpinSite(siteId(selectedPin));
      setPinNote("Location unpinned.");
      return;
    }
    const taluka = selected?.taluka;
    if (!taluka || taluka.lat == null || taluka.lon == null) return;
    const host = data ? findDistrictInState(data.districts, taluka.state, taluka.district) : null;
    const result = pinSite({
      state: host?.state || taluka.state || "",
      district: host?.district || taluka.district || "",
      taluka: taluka.taluka || undefined,
      lat: taluka.lat,
      lon: taluka.lon,
      radiusKm: filters.radiusKm,
      label: taluka.taluka || host?.district || "Taluka",
      source: "scan",
    });
    setPinNote(result.ok ? "Location pinned." : result.reason);
  };

  useEffect(() => {
    if (!selected?.taluka) return;
    if (selected.taluka.lat != null) setLatDraft(String(selected.taluka.lat));
    if (selected.taluka.lon != null) setLonDraft(String(selected.taluka.lon));
  }, [selected?.taluka.taluka, selected?.taluka.lat, selected?.taluka.lon]);

  const locationHrefFromDraft = (() => {
    const lat = Number(latDraft);
    const lon = Number(lonDraft);
    const base = selected
      ? `/suitability/feedstock?state=${encodeURIComponent(selected.taluka.state || "")}&district=${encodeURIComponent(selected.taluka.district || "")}&taluka=${encodeURIComponent(selected.taluka.taluka || "")}&radius=${filters.radiusKm}`
      : `/suitability/feedstock?state=${encodeURIComponent(filters.state || "")}&radius=${filters.radiusKm}`;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return base;
    const pin = pinDraft.trim() ? `&pin=${encodeURIComponent(pinDraft.trim())}` : "";
    return `${base}&lat=${lat}&lon=${lon}${pin}`;
  })();

  if (loading) return <div className="py-16 text-center text-muted">Scanning talukas…</div>;
  if (error || !data) return <div className="py-16 text-center text-pass">{error || "No data"}</div>;

  const highFit = suggestions.filter((s) => s.band === "high").length;
  const bestBiomass = suggestions.reduce((max, s) => Math.max(max, s.biomassInRadiusKtpa), 0);
  const top = suggestions[0] || null;
  const selectedRank = selected ? suggestions.findIndex((s) => s.id === selected.id) + 1 : 0;
  const passCount = selected ? selected.checks.filter((c) => c.pass).length : 0;
  const weakCheck = selected?.checks.find((c) => !c.pass);
  const biomassLabel = BIOMASS_OPTIONS.find((o) => o.id === filters.biomass)?.label || "Any surplus";
  const inspectorShown = Boolean(selected) && inspectorOpen;
  const mapInset = isDesktop
    ? { top: 56, left: drawerOpen ? 392 : 56, right: inspectorShown ? 372 : 0 }
    : { top: 56, bottom: 48 };
  const suitabilityHref = (s: NonNullable<typeof selected>) =>
    s.taluka.lat != null && s.taluka.lon != null
      ? `/suitability/feedstock?state=${encodeURIComponent(s.taluka.state || "")}&district=${encodeURIComponent(s.taluka.district || "")}&taluka=${encodeURIComponent(s.taluka.taluka || "")}&lat=${s.taluka.lat}&lon=${s.taluka.lon}&radius=${filters.radiusKm}`
      : "/suitability/feedstock";

  return (
    <div className="space-y-4">
      <MapStage>
        <div className="absolute inset-0">
          <ScanMap
            suggestions={suggestions.slice(0, 200)}
            selectedId={selectedId}
            highlightId={hoverId}
            radiusKm={filters.radiusKm}
            onSelect={chooseTaluka}
            onHover={setHoverId}
            inset={mapInset}
          />
        </div>

        <KpiStrip
          className={cn(drawerOpen ? "lg:left-[404px]" : "lg:left-[68px]", "lg:right-[210px]")}
          items={[
            { label: "Talukas match", value: String(suggestions.length) },
            { label: "High fit", value: String(highFit) },
            {
              label: "Top score",
              value: top ? String(top.score) : "—",
              hint: top?.taluka.taluka || undefined,
            },
            {
              label: `Best biomass · ${filters.radiusKm} km`,
              value: `${fmt(bestBiomass, 0)} KTPA`,
            },
          ]}
        />

        {pins.length ? (
          <Link
            to="/compare"
            className={cn(
              "absolute right-3 top-3 z-20 hidden items-center rounded-full px-4 py-2.5 text-sm font-semibold text-navy hover:border-leaf/50 lg:inline-flex",
              glass
            )}
          >
            Compare pinned · {pins.length}
          </Link>
        ) : null}

        <MapDrawer
          open={drawerOpen}
          onOpenChange={setDrawerOpen}
          title="Taluka scan"
          triggerLabel={`Ranked talukas · ${suggestions.length}`}
        >
          <PanelSection
            className="pt-1"
            title="Filters"
            action={
              <button
                type="button"
                aria-expanded={filtersOpen}
                onClick={() => setFiltersOpen((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-leaf hover:text-navy-2"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                {filtersOpen ? "Done" : "Edit"}
              </button>
            }
          >
            {filtersOpen ? (
              <div className="grid grid-cols-2 gap-2.5">
                <Field label="State">
                  <Select value={filters.state} onChange={(e) => patch("state", e.target.value)}>
                    {locationStates.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="District">
                  <Select value={filters.district} onChange={(e) => patch("district", e.target.value)}>
                    <option value="">All districts</option>
                    {districtsInState.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </Select>
                </Field>
                <div className="col-span-2">
                  <Field label={`Catchment radius · ${filters.radiusKm} km`}>
                    <input
                      type="range"
                      min={15}
                      max={300}
                      step={5}
                      value={filters.radiusKm}
                      aria-label="Catchment radius in km"
                      onChange={(e) => {
                        const radiusKm = Number(e.target.value);
                        patch("radiusKm", radiusKm);
                        if (site) setRadius(radiusKm);
                      }}
                      className="mt-1 w-full accent-leaf"
                    />
                  </Field>
                </div>
                <Field label="Biomass type">
                  <Select
                    value={filters.biomass}
                    onChange={(e) => patch("biomass", e.target.value as BiomassKind)}
                  >
                    {BIOMASS_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Min biomass (KTPA)">
                  <Input
                    type="number"
                    value={filters.minBiomassKtpa}
                    onChange={(e) => patch("minBiomassKtpa", Number(e.target.value))}
                  />
                </Field>
                <Field label="Max pipeline (km)">
                  <Input
                    type="number"
                    value={filters.maxPipelineKm}
                    onChange={(e) => patch("maxPipelineKm", Number(e.target.value))}
                  />
                </Field>
                {isPellet ? (
                  <Field label="Competition">
                    <div className="flex min-h-[38px] items-center text-xs text-muted">
                      Pellet and briquette units
                    </div>
                  </Field>
                ) : (
                  <Field label="Min gas demand (TPD)">
                    <Input
                      type="number"
                      value={filters.minDemandTpd}
                      onChange={(e) => patch("minDemandTpd", Number(e.target.value))}
                    />
                  </Field>
                )}
                <label className="col-span-2 flex items-center gap-2 text-sm text-navy">
                  <input
                    type="checkbox"
                    checked={filters.requirePipeline}
                    onChange={(e) => patch("requirePipeline", e.target.checked)}
                  />
                  Pipeline required
                </label>
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {[
                  <>
                    <b className="font-semibold">{filters.state || "All states"}</b> ·{" "}
                    {filters.district || "all districts"}
                  </>,
                  <>
                    <b className="font-semibold">{filters.radiusKm} km</b> radius
                  </>,
                  <>
                    {biomassLabel} <b className="font-semibold">≥ {filters.minBiomassKtpa} KTPA</b>
                  </>,
                  <>
                    Pipeline <b className="font-semibold">≤ {filters.maxPipelineKm} km</b>
                    {filters.requirePipeline ? " · required" : ""}
                  </>,
                  isPellet ? (
                    <>Competition: pellet units</>
                  ) : (
                    <>
                      Demand <b className="font-semibold">≥ {filters.minDemandTpd} TPD</b>
                    </>
                  ),
                ].map((chip, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setFiltersOpen(true)}
                    className="whitespace-nowrap rounded-full border border-line bg-white px-2.5 py-1 text-[11.5px] text-navy hover:border-leaf/50"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            )}
            <details className="mt-2.5 text-xs">
              <summary className="cursor-pointer select-none font-semibold text-muted hover:text-navy">
                Open suitability at coordinates
              </summary>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Input
                  aria-label="Latitude"
                  value={latDraft}
                  inputMode="decimal"
                  placeholder="Latitude"
                  onChange={(e) => setLatDraft(e.target.value)}
                />
                <Input
                  aria-label="Longitude"
                  value={lonDraft}
                  inputMode="decimal"
                  placeholder="Longitude"
                  onChange={(e) => setLonDraft(e.target.value)}
                />
                <Input
                  aria-label="PIN label"
                  value={pinDraft}
                  placeholder="PIN, e.g. 390001"
                  onChange={(e) => setPinDraft(e.target.value)}
                />
                <Link to={locationHrefFromDraft}>
                  <Button variant="secondary" className="w-full">
                    <MapPinned className="h-4 w-4" /> Open
                  </Button>
                </Link>
              </div>
            </details>
          </PanelSection>

          <PanelSection title={`${sitesTitle} · ${suggestions.length}`} action={<span className="text-[11px] text-muted">By score</span>}>
            <ul className="-mx-2 space-y-0.5" onMouseLeave={() => setHoverId(null)}>
              {suggestions.slice(0, 150).map((s, i) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onMouseEnter={() => setHoverId(s.id)}
                    onFocus={() => setHoverId(s.id)}
                    onClick={() => chooseTaluka(s.id)}
                    className={cn(
                      "grid w-full grid-cols-[22px_1fr_64px_40px] items-center gap-2 rounded-xl px-2 py-2 text-left text-[12.5px] transition",
                      s.id === selectedId
                        ? "bg-mist ring-1 ring-navy-2/40"
                        : s.id === hoverId
                          ? "bg-invest-bg"
                          : "hover:bg-mist/60"
                    )}
                  >
                    <span className="text-right text-[11.5px] tabular text-muted">{i + 1}</span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-navy">{s.taluka.taluka}</span>
                      <span className="block truncate text-[11px] text-muted">{s.taluka.district}</span>
                      <span className="mt-1 flex gap-[3px]" aria-label={`${s.checks.filter((c) => c.pass).length} of ${s.checks.length} checks pass`}>
                        {s.checks.map((c) => (
                          <i
                            key={c.id}
                            title={`${c.label}: ${c.value}`}
                            className={cn(
                              "h-[7px] w-[7px] rounded-full",
                              c.pass ? "bg-leaf" : "border-[1.5px] border-[#c7a14a]"
                            )}
                          />
                        ))}
                      </span>
                    </span>
                    <span className="text-right text-[11.5px] tabular text-navy">
                      {fmt(s.biomassInRadiusKtpa, 0)}
                      <span className="block text-[10.5px] text-muted">KTPA</span>
                    </span>
                    <span
                      className={cn(
                        "justify-self-end rounded-full px-2 py-0.5 text-xs font-bold tabular",
                        s.band === "high"
                          ? "bg-invest-bg text-invest"
                          : s.band === "med"
                            ? "bg-[#f1ecd2] text-[#7a6a1f]"
                            : "bg-mist text-muted"
                      )}
                    >
                      {s.score}
                    </span>
                  </button>
                </li>
              ))}
              {!suggestions.length ? (
                <li className="px-2 py-6 text-center text-xs text-muted">
                  No talukas match. Widen the radius or lower the minimum biomass.
                </li>
              ) : null}
            </ul>
          </PanelSection>
        </MapDrawer>

        <MapLegend
          className={drawerOpen ? "lg:left-[404px]" : "lg:left-[68px]"}
          items={[
            { label: "High fit", swatch: <i className="h-2.5 w-2.5 rounded-full" style={{ background: SCAN_FIT_COLORS.high }} /> },
            { label: "Medium fit", swatch: <i className="h-2.5 w-2.5 rounded-full" style={{ background: SCAN_FIT_COLORS.med }} /> },
            { label: "Low fit", swatch: <i className="h-2.5 w-2.5 rounded-full" style={{ background: SCAN_FIT_COLORS.low }} /> },
            {
              label: `Selected · ${filters.radiusKm} km catchment`,
              swatch: <i className="h-2.5 w-2.5 rounded-full border-2 border-navy bg-white" />,
            },
          ]}
        />

        {selected ? (
          <MapInspector
            open={inspectorShown}
            onClose={closeInspector}
            eyebrow={`Rank ${selectedRank} of ${suggestions.length}`}
            lead={<ScoreRing score={selected.score} band={selected.band} />}
            title={selected.taluka.taluka || "Taluka"}
            meta={`${selected.taluka.district}, ${selected.taluka.state} · ${filters.radiusKm} km catchment`}
            footer={
              <>
                <Link to={suitabilityHref(selected)} className="flex-1">
                  <Button variant="secondary" className="w-full rounded-full">
                    Open suitability
                  </Button>
                </Link>
                <Button
                  variant="primary"
                  className="flex-1 rounded-full bg-navy hover:bg-navy-2"
                  aria-pressed={Boolean(selectedPin)}
                  onClick={pinSelected}
                >
                  <MapPin className="h-4 w-4" />
                  {selectedPin ? "UNPIN" : "PIN"}
                </Button>
              </>
            }
          >
            <PanelSection>
              <p className="text-xs text-muted">
                {passCount} of {selected.checks.length} checks pass
                {weakCheck ? ` · weak on ${weakCheck.label.toLowerCase()}` : ""}
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <StatTile label="Biomass in radius" value={fmt(selected.biomassInRadiusKtpa, 0)} unit="KTPA" />
                <StatTile
                  label="Pipeline"
                  value={
                    selected.pipelineKm != null
                      ? `${fmt(selected.pipelineKm, 0)} km`
                      : selected.pipelineOk
                        ? "Yes"
                        : "—"
                  }
                  unit="to the nearest grid"
                />
                <StatTile
                  label={isPellet ? "Pellet competition" : "CBG competition"}
                  value={String(selected.competitorsInRadius)}
                  unit={
                    isPellet
                      ? `${selected.pelletsInRadius} units · ${selected.closedInRadius} closed`
                      : "plants in nearby districts"
                  }
                />
                <StatTile label="Talukas" value={String(selected.talukasInRadius)} unit="in the catchment" />
              </div>
            </PanelSection>
            <PanelSection title="Screening checks">
              <ul>
                {selected.checks.map((c) => (
                  <li
                    key={c.id}
                    className="flex items-center justify-between gap-3 border-b border-dashed border-line/80 py-1.5 text-[12.5px] last:border-b-0"
                  >
                    <span className="flex items-center gap-2 text-navy">
                      <span
                        className={cn(
                          "grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full text-[11px] font-bold",
                          c.pass ? "bg-invest-bg text-invest" : "bg-watch-bg text-watch"
                        )}
                        aria-label={c.pass ? "Pass" : "Fail"}
                      >
                        {c.pass ? "✓" : "!"}
                      </span>
                      <span>
                        {c.label}
                        <span className="block text-[10.5px] text-muted">Need {c.cutoff}</span>
                      </span>
                    </span>
                    <span className="whitespace-nowrap text-xs tabular text-navy">{c.value}</span>
                  </li>
                ))}
              </ul>
              {pinNote ? <p className="mt-2 text-[11px] font-medium text-leaf">{pinNote}</p> : null}
            </PanelSection>
          </MapInspector>
        ) : null}
      </MapStage>
    </div>
  );
}

function ScoreRing({ score, band }: { score: number; band: "high" | "med" | "low" }) {
  const r = 23;
  const circ = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 54 54" className="h-[54px] w-[54px] shrink-0" role="img" aria-label={`Score ${score}`}>
      <circle cx={27} cy={27} r={r} fill="none" stroke="#d4e4dc" strokeWidth={6} />
      <circle
        cx={27}
        cy={27}
        r={r}
        fill="none"
        stroke={SCAN_FIT_COLORS[band]}
        strokeWidth={6}
        strokeLinecap="round"
        strokeDasharray={`${(Math.max(0, Math.min(100, score)) / 100) * circ} ${circ}`}
        transform="rotate(-90 27 27)"
      />
      <text x={27} y={32} textAnchor="middle" fontSize={15} fontWeight={600} fill="#14241a">
        {score}
      </text>
    </svg>
  );
}
