import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { MapPinned } from "lucide-react";
import { ScanMap } from "../components/ScanMap";
import {
  Button,
  CapsBadge,
  Card,
  CardBody,
  CardHeader,
  Field,
  Input,
  LevelPill,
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
import { fmt } from "../lib/utils";
import { cn } from "../lib/utils";

export function ScannerPage() {
  const { data, params, loading, error, toggleCompare, compareIds } = useData();
  const [filters, setFilters] = useState<ScanFilters>(DEFAULT_SCAN_FILTERS);
  const [selectedId, setSelectedId] = useState<string | null>(null);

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

  const patch = <K extends keyof ScanFilters>(key: K, value: ScanFilters[K]) => {
    setFilters((f) => ({ ...f, [key]: value }));
  };

  if (loading) return <div className="py-16 text-center text-muted">Finding locations…</div>;
  if (error || !data) return <div className="py-16 text-center text-pass">{error || "No data"}</div>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-navy">Location Scanner</h1>
          <p className="mt-1 text-sm text-muted">
            Find the best <span className="font-medium text-navy">taluka centre</span> for a
            catchment radius — filters from the CBG Location Shortlist checks (pipeline, biomass
            type / qty, competition, demand).
          </p>
        </div>
        <div className="text-xs text-muted">
          Coverage · {(data.talukas || []).length} talukas · {locationStates.join(", ")}
        </div>
      </div>

      <Card>
        <CardBody className="grid gap-3 md:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-8">
          <Field label="State">
            <Select
              value={filters.state}
              onChange={(e) => patch("state", e.target.value)}
            >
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
          <Field label={`Catchment radius · ${filters.radiusKm} km`}>
            <input
              type="range"
              min={25}
              max={200}
              step={5}
              value={filters.radiusKm}
              onChange={(e) => patch("radiusKm", Number(e.target.value))}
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
          <Field label="Min biomass in radius (KTPA)">
            <Input
              type="number"
              value={filters.minBiomassKtpa}
              onChange={(e) => patch("minBiomassKtpa", Number(e.target.value))}
            />
          </Field>
          <Field label="Max pipeline distance (km)">
            <Input
              type="number"
              value={filters.maxPipelineKm}
              onChange={(e) => patch("maxPipelineKm", Number(e.target.value))}
            />
          </Field>
          <Field label="Min district demand (TPD)">
            <Input
              type="number"
              value={filters.minDemandTpd}
              onChange={(e) => patch("minDemandTpd", Number(e.target.value))}
            />
          </Field>
          <div className="flex flex-col justify-end gap-2 pb-1 text-sm text-muted">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={filters.requirePipeline}
                onChange={(e) => patch("requirePipeline", e.target.checked)}
              />
              Pipeline required
            </label>
            <div className="text-xs">{suggestions.length} taluka matches</div>
          </div>
        </CardBody>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[1fr_1.05fr]">
        <Card>
          <CardHeader
            title="Suggested talukas"
            subtitle={`Ranked by ${filters.radiusKm} km catchment fit · pin = taluka centre`}
          />
          <div className="max-h-[70vh] overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-white text-xs text-muted">
                <tr className="border-b border-line">
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">Taluka</th>
                  <th className="px-3 py-2">Score</th>
                  <th className="px-3 py-2">In radius</th>
                  <th className="px-3 py-2">Pipeline</th>
                  <th className="px-3 py-2">Checks</th>
                </tr>
              </thead>
              <tbody>
                {suggestions.slice(0, 150).map((s, i) => (
                  <tr
                    key={s.id}
                    className={cn(
                      "cursor-pointer border-b border-line/70 hover:bg-canvas/80",
                      selectedId === s.id && "bg-canvas"
                    )}
                    onClick={() => setSelectedId(s.id)}
                  >
                    <td className="px-3 py-2 tabular text-muted">{i + 1}</td>
                    <td className="px-3 py-2">
                      <div className="font-medium text-navy">{s.taluka.taluka}</div>
                      <div className="text-[11px] text-muted">
                        {s.taluka.district}, {s.taluka.state}
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <span className="tabular font-semibold">{s.score}</span>
                        <CapsBadge band={s.band} />
                      </div>
                    </td>
                    <td className="px-3 py-2 text-xs">
                      <div className="tabular font-medium">
                        {fmt(s.biomassInRadiusKtpa, 0)} KTPA
                      </div>
                      <div className="text-muted">
                        {s.talukasInRadius} talukas · {s.plantsInRadius + s.pelletsInRadius}{" "}
                        competitors
                      </div>
                    </td>
                    <td className="px-3 py-2 text-xs">
                      {s.pipelineKm != null ? `${fmt(s.pipelineKm, 0)} km` : s.pipelineOk ? "Yes" : "—"}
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
                      No talukas match these filters. Widen radius or lower min biomass.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="space-y-4">
          <ScanMap
            suggestions={suggestions.slice(0, 200)}
            selectedId={selectedId}
            radiusKm={filters.radiusKm}
            onSelect={setSelectedId}
            height={560}
          />

          {selected && (
            <Card>
              <CardHeader
                title={`${selected.taluka.taluka}`}
                subtitle={`${selected.taluka.district}, ${selected.taluka.state} · centre pin + ${filters.radiusKm} km radius`}
                action={<CapsBadge band={selected.band} score={selected.score} />}
              />
              <CardBody className="space-y-4">
                <p className="text-sm text-muted">{selected.summary}</p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Stat
                    label="Biomass in radius"
                    value={`${fmt(selected.biomassInRadiusKtpa, 0)} KTPA`}
                  />
                  <Stat label="Total surplus" value={`${fmt(selected.totalSurplusInRadiusKtpa, 0)} KTPA`} />
                  <Stat
                    label="Competition"
                    value={`${selected.plantsInRadius + selected.pelletsInRadius}`}
                    hint={`${selected.plantsInRadius} CBG · ${selected.pelletsInRadius} pellet · ${selected.closedInRadius} closed`}
                  />
                  <Stat
                    label="Demand"
                    value={`${fmt(selected.demandTpd, 1)} TPD`}
                    hint={
                      selected.pipelineKm != null
                        ? `Pipeline ${fmt(selected.pipelineKm, 0)} km`
                        : "Pipeline n/a"
                    }
                  />
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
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
                        <div className="text-[11px] text-muted">Cutoff {c.cutoff}</div>
                      </div>
                      <div className="tabular text-xs font-semibold">{c.value}</div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2">
                  <Link
                    to={`/catchment?state=${encodeURIComponent(selected.taluka.state || "")}&district=${encodeURIComponent(selected.taluka.district || "")}&lat=${selected.taluka.lat}&lon=${selected.taluka.lon}&radius=${filters.radiusKm}`}
                  >
                    <Button variant="primary">
                      <MapPinned className="h-4 w-4" /> Open catchment
                    </Button>
                  </Link>
                  <Link
                    to={`/?state=${encodeURIComponent(selected.taluka.state || "")}&district=${encodeURIComponent(selected.taluka.district || "")}`}
                  >
                    <Button variant="secondary">District dossier</Button>
                  </Link>
                  <Button
                    variant="ghost"
                    onClick={() =>
                      toggleCompare(`${selected.taluka.state}|${selected.taluka.district}`)
                    }
                  >
                    {compareIds.includes(`${selected.taluka.state}|${selected.taluka.district}`)
                      ? "In compare"
                      : "Add district to compare"}
                  </Button>
                </div>
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
