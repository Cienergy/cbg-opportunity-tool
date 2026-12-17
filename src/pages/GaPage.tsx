import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { IndiaMap } from "../components/IndiaMap";
import {
  Card,
  CardBody,
  CardHeader,
  Field,
  Input,
  LevelPill,
  Select,
  Stat,
  VerdictBadge,
} from "../components/ui";
import { useData } from "../lib/DataContext";
import { assessGa, fmt, rankGas, type Pillar } from "../lib/feasibility";
import { gaCoversDistrict } from "../lib/gasCatchment";
import { matchesState, type GA } from "../lib/types";
import { cn } from "../lib/utils";

export function GaPage() {
  const { data, params, loading, error } = useData();
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [stateFilter, setStateFilter] = useState("");
  const [activePillar, setActivePillar] = useState<Pillar["id"]>("demand");

  const ranked = useMemo(() => {
    if (!data) return [];
    return rankGas(data.gas, params);
  }, [data, params]);

  const selected = useMemo(() => {
    if (!data) return null;
    const id = searchParams.get("ga");
    if (id) return data.gas.find((g) => String(g.gaId) === id) || null;
    return ranked[0]?.g || data.gas[0] || null;
  }, [data, searchParams, ranked]);

  useEffect(() => {
    if (!selected?.gaId || searchParams.get("ga")) return;
    setSearchParams({ ga: String(selected.gaId) }, { replace: true });
  }, [selected, searchParams, setSearchParams]);

  const selectGa = (g: GA) => {
    if (g.gaId) setSearchParams({ ga: String(g.gaId) });
    setQuery("");
    setStateFilter(g.state || "");
  };

  const feasibility = useMemo(() => {
    if (!selected) return null;
    return assessGa(selected, params);
  }, [selected, params]);

  const coveredDistricts = useMemo(() => {
    if (!data || !selected) return [];
    return data.districts
      .filter((d) => gaCoversDistrict(selected.area, d.district))
      .sort((a, b) => b.currentDemandTpd - a.currentDemandTpd);
  }, [data, selected]);

  const searchHits = useMemo(() => {
    if (!data) return [];
    if (query.trim().length < 1) {
      if (!stateFilter) return [];
      return ranked
        .filter((r) => matchesState(r.g.state, stateFilter) || (r.g.state || "").includes(stateFilter))
        .slice(0, 14)
        .map((r) => r.g);
    }
    const q = query.trim().toLowerCase();
    return data.gas
      .filter((g) => {
        if (stateFilter && !(matchesState(g.state, stateFilter) || (g.state || "").includes(stateFilter))) return false;
        return (
          g.area?.toLowerCase().includes(q) ||
          g.gaId?.toLowerCase().includes(q) ||
          g.entity?.toLowerCase().includes(q) ||
          g.state?.toLowerCase().includes(q)
        );
      })
      .slice(0, 14);
  }, [data, query, stateFilter, ranked]);

  const states = useMemo(() => {
    if (!data) return [];
    return [...new Set(data.gas.map((g) => g.state).filter(Boolean))].sort() as string[];
  }, [data]);

  const stateMetric = useMemo(() => {
    const m: Record<string, number> = {};
    for (const row of ranked) {
      if (!row.g.state) continue;
      m[row.g.state] = Math.max(m[row.g.state] || 0, row.feasibility.score);
    }
    return m;
  }, [ranked]);

  if (loading) return <div className="py-16 text-center text-muted">Loading GAs…</div>;
  if (error || !data || !selected || !feasibility) {
    return <div className="py-16 text-center text-pass">{error || "No data"}</div>;
  }

  const active = feasibility.pillars.find((p) => p.id === activePillar);

  return (
    <div className="grid gap-4 xl:grid-cols-[320px_1fr]">
      <aside className="space-y-4">
        <Card>
          <CardHeader title="Find a GA" />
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
              <Input value={query} placeholder="GA area, ID, entity" onChange={(e) => setQuery(e.target.value)} />
            </Field>
            <div className="max-h-64 space-y-1 overflow-auto">
              {searchHits.map((g) => (
                <button
                  key={String(g.gaId)}
                  type="button"
                  className={cn(
                    "w-full rounded-lg px-3 py-2 text-left hover:bg-canvas",
                    selected.gaId === g.gaId && "bg-canvas"
                  )}
                  onClick={() => selectGa(g)}
                >
                  <div className="text-sm font-medium">{g.area}</div>
                  <div className="text-[11px] text-muted">
                    {g.gaId} · {fmt(g.currentDemandTpd, 1)} TPD
                  </div>
                </button>
              ))}
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="India" />
          <CardBody>
            <IndiaMap
              selectedState={selected.state}
              metricByState={stateMetric}
              onSelectState={(s) => setStateFilter(s || "")}
            />
          </CardBody>
        </Card>
      </aside>

      <section className="space-y-4">
        <div>
          <div className="mb-2">
            <VerdictBadge verdict={feasibility.verdict} score={feasibility.score} />
          </div>
          <h1 className="text-3xl font-semibold text-navy">{selected.area}</h1>
          <p className="mt-1 text-sm text-muted">
            {selected.state} · {selected.entity} · {feasibility.summary}
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Current demand" value={`${fmt(selected.currentDemandTpd, 1)} TPD`} />
          <Stat label="5Y demand" value={`${fmt(selected.futureDemandTpd, 1)} TPD`} />
          <Stat label="Biomass" value={`${fmt(selected.netSurplusKtpa, 0)} KTPA`} />
          <Stat label="Plants" value={String(selected.plantCount)} />
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {feasibility.pillars.map((p) => (
            <button
              key={p.id}
              type="button"
              className={cn(
                "rounded-xl border border-line bg-card p-4 text-left",
                activePillar === p.id && "border-navy-2 ring-1 ring-navy-2/30"
              )}
              onClick={() => setActivePillar(p.id)}
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs uppercase text-muted">{p.label}</span>
                <LevelPill level={p.level} />
              </div>
              <div className="text-sm font-semibold">{p.headline}</div>
            </button>
          ))}
        </div>

        {active && (
          <Card>
            <CardHeader title={active.label} subtitle={active.headline} />
            <CardBody className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {active.metrics.map((m) => (
                <div key={m.label}>
                  <div className="text-xs text-muted">{m.label}</div>
                  <div className="tabular text-sm font-semibold">{m.value}</div>
                </div>
              ))}
            </CardBody>
          </Card>
        )}

        <Card>
          <CardHeader title="Covered districts" subtitle={`${coveredDistricts.length} matched from GA area string`} />
          <div className="max-h-72 overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-white text-xs text-muted">
                <tr className="border-b border-line">
                  <th className="px-3 py-2">District</th>
                  <th className="px-3 py-2">Demand</th>
                  <th className="px-3 py-2">Surplus</th>
                  <th className="px-3 py-2">Open</th>
                </tr>
              </thead>
              <tbody>
                {coveredDistricts.slice(0, 80).map((d) => (
                  <tr key={`${d.state}-${d.district}`} className="border-b border-line/70">
                    <td className="px-3 py-2">{d.district}</td>
                    <td className="px-3 py-2 tabular">{fmt(d.currentDemandTpd, 1)}</td>
                    <td className="px-3 py-2 tabular">{fmt(d.netSurplusKtpa, 0)}</td>
                    <td className="px-3 py-2">
                      <Link
                        className="text-navy-2 hover:underline"
                        to={`/?state=${encodeURIComponent(d.state || "")}&district=${encodeURIComponent(d.district || "")}`}
                      >
                        Dossier
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </section>
    </div>
  );
}
