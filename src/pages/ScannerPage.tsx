import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { MapPinned } from "lucide-react";
import { ScanMap } from "../components/ScanMap";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  Field,
  Fold,
  Input,
  LevelPill,
  PageIntro,
  Select,
  Stat,
} from "../components/ui";
import { useData } from "../lib/DataContext";
import {
  BIOMASS_OPTIONS,
  DEFAULT_SCAN_FILTERS,
  suggestTalukaLocations,
  type BiomassKind,
  type ScanFilters,
} from "../lib/scanLocations";
import { findDistrictInState } from "../lib/types";
import { siteId, useSite } from "../lib/SiteContext";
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
  const modeLabel = isPellet ? "Pellets & briquettes" : "CBG";
  const sitesTitle = isPellet ? "Suitable talukas · pellets" : "Suitable talukas · CBG";
  const patch = <K extends keyof ScanFilters>(key: K, value: ScanFilters[K]) => {
    setFilters((f) => ({ ...f, [key]: value }));
  };

  const chooseTaluka = (id: string) => {
    setSelectedId(id);
    const hit = suggestions.find((s) => s.id === id);
    const taluka = hit?.taluka;
    if (!taluka || taluka.lat == null || taluka.lon == null) return;
  };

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

  return (
    <div className="space-y-4">
      <PageIntro
        eyebrow="Taluka scan"
        title="Site Selection Optimizer"
        body={
          <>
            Choose a state and district, then rank matching{" "}
            <span className="font-semibold text-navy">talukas</span> for{" "}
            <span className="font-semibold text-navy">{modeLabel}</span>. Pin up to three locations.
            Location Suitability reads the same point and radius.
          </>
        }
        action={
          <div className="animate-rise stagger-2 rounded-2xl border border-line/80 bg-card/80 px-4 py-3 text-right text-xs text-muted backdrop-blur-sm">
            <div className="font-display text-2xl font-semibold tabular text-navy">
              {suggestions.length}
            </div>
            <div className="mt-0.5">
              talukas · {filters.state}
              {filters.district ? ` · ${filters.district}` : ""} · {filters.radiusKm} km
            </div>
          </div>
        }
      />

      <Card>
        <CardBody className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="State">
              <Select value={filters.state} onChange={(e) => patch("state", e.target.value)}>
                {locationStates.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="District (optional)">
              <Select value={filters.district} onChange={(e) => patch("district", e.target.value)}>
                <option value="">All districts</option>
                {districtsInState.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={`Radius · ${filters.radiusKm} km`}>
              <input
                type="range"
                min={15}
                max={300}
                step={5}
                value={filters.radiusKm}
                onChange={(e) => {
                  const radiusKm = Number(e.target.value);
                  patch("radiusKm", radiusKm);
                  if (site) setRadius(radiusKm);
                }}
                className="mt-2 w-full"
              />
            </Field>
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
                  Pellet / briquette units only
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
            <Field label="Options">
              <div className="flex min-h-[38px] flex-col justify-center gap-1 text-sm text-muted">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={filters.requirePipeline}
                    onChange={(e) => patch("requirePipeline", e.target.checked)}
                  />
                  Pipeline required
                </label>
                <div className="text-[11px]">
                  {isPellet ? "Competition = pellet units" : "Competition = CBG plants in radius"}
                </div>
              </div>
            </Field>
          </div>
          <div className="grid gap-3 border-t border-line/70 pt-3 sm:grid-cols-2 lg:grid-cols-4">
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
            <div className="flex flex-col justify-end">
              <Link to={locationHrefFromDraft}>
                <Button variant="secondary" className="w-full">
                  <MapPinned className="h-4 w-4" /> Open suitability
                </Button>
              </Link>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* List + map share one laptop row; detail sits full-width underneath */}
      <div className="grid min-w-0 items-stretch gap-4 lg:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <Card className="flex h-[min(70dvh,720px)] min-h-[480px] min-w-0 flex-col overflow-hidden">
          <CardHeader
            title={sitesTitle}
            subtitle={`Taluka centres ranked for a ${filters.radiusKm} km radius`}
          />
          <div className="min-h-0 flex-1 overflow-x-auto overflow-y-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-card/95 text-xs text-muted backdrop-blur">
                <tr className="border-b border-line/70">
                  <th className="px-3 py-2.5 font-semibold">#</th>
                  <th className="px-3 py-2.5 font-semibold">Taluka</th>
                  <th className="px-3 py-2.5 font-semibold">Score</th>
                  <th className="px-3 py-2.5 font-semibold">In radius</th>
                  <th className="px-3 py-2.5 font-semibold">Pipeline</th>
                  <th className="px-3 py-2.5 font-semibold">Fit</th>
                </tr>
              </thead>
              <tbody>
                {suggestions.slice(0, 150).map((s, i) => (
                  <tr
                    key={s.id}
                    className={cn(
                      "cursor-pointer border-b border-line/60 transition hover:bg-mist/50",
                      selectedId === s.id && "bg-mist/70"
                    )}
                    onClick={() => chooseTaluka(s.id)}
                  >
                    <td className="px-3 py-2 tabular text-muted">{i + 1}</td>
                    <td className="px-3 py-2">
                      <div className="font-medium text-navy">{s.taluka.taluka}</div>
                      <div className="text-[11px] text-muted">
                        {s.taluka.district}, {s.taluka.state}
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <span className="tabular font-semibold">{s.score}</span>
                    </td>
                    <td className="px-3 py-2 text-xs">
                      <div className="tabular font-medium">
                        {fmt(s.biomassInRadiusKtpa, 0)} KTPA
                      </div>
                      <div className="text-muted">
                        {s.talukasInRadius} talukas · {s.competitorsInRadius}{" "}
                        {isPellet ? "pellet units" : "CBG plants"}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-xs">
                      {s.pipelineKm != null
                        ? `${fmt(s.pipelineKm, 0)} km`
                        : s.pipelineOk
                          ? "Yes"
                          : "—"}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-1">
                        {s.checks.slice(0, 4).map((c) => (
                          <LevelPill key={c.id} level={c.pass ? "high" : "low"} />
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
                {!suggestions.length && (
                  <tr>
                    <td colSpan={6} className="px-3 py-10 text-center text-sm text-muted">
                      No talukas match. Widen radius or lower min biomass.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="h-[min(70dvh,720px)] min-h-[480px] min-w-0 overflow-hidden rounded-2xl">
          <ScanMap
            suggestions={suggestions.slice(0, 200)}
            selectedId={selectedId}
            radiusKm={filters.radiusKm}
            onSelect={chooseTaluka}
            height="100%"
          />
        </div>
      </div>

      {pinNote ? <p className="text-xs text-muted">{pinNote}</p> : null}

      {selected && (
        <Card>
          <CardHeader
            title={`Taluka · ${selected.taluka.taluka}`}
            subtitle={`District ${selected.taluka.district}, ${selected.taluka.state} · ${filters.radiusKm} km radius`}
          />
          <CardBody className="space-y-4">
            <p className="text-sm text-muted">{selected.summary}</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              <Stat
                label="Coordinates"
                value={
                  selected.taluka.lat != null && selected.taluka.lon != null
                    ? `${fmt(selected.taluka.lat, 4)}, ${fmt(selected.taluka.lon, 4)}`
                    : "—"
                }
                hint="Taluka centre (lat, lon)"
              />
              <Stat
                label="Biomass in radius"
                value={`${fmt(selected.biomassInRadiusKtpa, 0)} KTPA`}
              />
              <Stat
                label={isPellet ? "Pellet competition" : "CBG competition"}
                value={String(selected.competitorsInRadius)}
                hint={
                  isPellet
                    ? `${selected.pelletsInRadius} units · ${selected.closedInRadius} closed`
                    : `${selected.plantsInRadius} plants in nearby districts`
                }
              />
              <Stat label="Score" value={selected.score} />
            </div>

            <Fold title="Screening checks">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {selected.checks.map((c) => (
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
            </Fold>

            <div className="flex flex-wrap gap-2">
              <Button variant="primary" aria-pressed={Boolean(selectedPin)} onClick={pinSelected}>
                {selectedPin ? "UNPIN" : "PIN"}
              </Button>
              <Link
                to={
                  selected.taluka.lat != null && selected.taluka.lon != null
                    ? `/suitability/feedstock?state=${encodeURIComponent(selected.taluka.state || "")}&district=${encodeURIComponent(selected.taluka.district || "")}&taluka=${encodeURIComponent(selected.taluka.taluka || "")}&lat=${selected.taluka.lat}&lon=${selected.taluka.lon}&radius=${filters.radiusKm}`
                    : "/suitability/feedstock"
                }
              >
                <Button variant="secondary">
                  <MapPinned className="h-4 w-4" /> Open suitability
                </Button>
              </Link>
              <Link to="/compare">
                <Button variant="ghost">Compare pinned locations</Button>
              </Link>
            </div>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
