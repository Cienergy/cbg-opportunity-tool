import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, X } from "lucide-react";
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
} from "../components/ui";
import { useData } from "../lib/DataContext";
import { assessDistrict, districtKey, fmt, scoreMaPlant } from "../lib/feasibility";
import { matchesState } from "../lib/types";
import { cn } from "../lib/utils";

export function ComparePage() {
  const { data, params, mode, compareIds, toggleCompare, clearCompare, loading, error } =
    useData();
  const [tab, setTab] = useState<"compare" | "ma">("compare");
  const [stateFilter, setStateFilter] = useState("Gujarat");
  const [query, setQuery] = useState("");

  const selected = useMemo(() => {
    if (!data) return [];
    return compareIds
      .map((id) => data.districts.find((d) => districtKey(d.state, d.district) === id))
      .filter(Boolean)
      .map((d) => d!);
  }, [data, compareIds]);

  const dossiers = useMemo(() => {
    if (!data) return [];
    return selected.map((d) => ({
      d,
      feasibility: assessDistrict(d, params, data.plants, null, mode),
    }));
  }, [selected, data, params, mode]);

  const states = useMemo(() => {
    if (!data) return [] as string[];
    return [...new Set(data.districts.map((d) => d.state).filter(Boolean))].sort() as string[];
  }, [data]);

  const pickerHits = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    return data.districts
      .filter((d) => {
        if (stateFilter && !matchesState(d.state, stateFilter)) return false;
        if (!q) return true;
        return (
          d.district?.toLowerCase().includes(q) || d.state?.toLowerCase().includes(q)
        );
      })
      .slice(0, 12);
  }, [data, stateFilter, query]);

  const maRows = useMemo(() => {
    if (!data) return [];
    if (mode === "pellet") {
      return (data.closedPlants || [])
        .map((p) => ({
          kind: "closed" as const,
          name: p.name,
          district: p.district,
          state: p.state,
          status: p.status,
          capacityTpd: null as number | null,
          score: 40 + (p.lat ? 10 : 0),
          reasons: ["Closed / distressed pellet-briquette unit"],
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 150);
    }
    return data.plants
      .map((p) => {
        const district = data.districts.find(
          (d) =>
            d.state?.toLowerCase() === (p.state || "").toLowerCase() &&
            d.district?.toLowerCase() === (p.district || "").toLowerCase()
        );
        const scored = scoreMaPlant(p, district, params);
        return {
          kind: "cbg" as const,
          name: p.plantName,
          district: p.district,
          state: p.state,
          status: p.status,
          capacityTpd: p.capacityTpd,
          score: scored.score,
          reasons: scored.reasons,
        };
      })
      .filter((r) => r.score >= 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 150);
  }, [data, params, mode]);

  if (loading) return <div className="py-16 text-center text-muted">Loading compare…</div>;
  if (error || !data) return <div className="py-16 text-center text-pass">{error || "No data"}</div>;

  const isPellet = mode === "pellet";

  return (
    <div className="space-y-4">
      <PageIntro
        eyebrow="Side by side"
        title="Compare"
        body={
          <>
            Up to three districts, scored for{" "}
            <span className="font-semibold text-navy">{isPellet ? "pellets" : "CBG"}</span>.
          </>
        }
        action={
          <div className="flex rounded-xl border border-line/80 bg-card/80 p-1 text-xs backdrop-blur-sm">
            <button
              type="button"
              className={cn(
                "rounded-lg px-3 py-1.5 font-semibold",
                tab === "compare" ? "bg-navy text-white" : "text-muted"
              )}
              onClick={() => setTab("compare")}
            >
              Districts ({selected.length}/3)
            </button>
            <button
              type="button"
              className={cn(
                "rounded-lg px-3 py-1.5 font-semibold",
                tab === "ma" ? "bg-navy text-white" : "text-muted"
              )}
              onClick={() => setTab("ma")}
            >
              Brownfield
            </button>
          </div>
        }
      />

      {tab === "compare" ? (
        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Add districts"
              subtitle="Search here, or use Add to compare on Find location"
              action={
                selected.length ? (
                  <Button variant="ghost" onClick={clearCompare}>
                    Clear all
                  </Button>
                ) : null
              }
            />
            <CardBody className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
              <Field label="State">
                <Select
                  value={stateFilter}
                  onChange={(e) => setStateFilter(e.target.value)}
                >
                  <option value="">All states</option>
                  {states.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Search district">
                <Input
                  value={query}
                  placeholder="e.g. Vadodara, Nashik"
                  onChange={(e) => setQuery(e.target.value)}
                />
              </Field>
              <div className="flex items-end text-xs text-muted md:pb-2">
                {selected.length}/3 selected · saved on this device
              </div>
            </CardBody>
            <div className="max-h-48 overflow-auto border-t border-line">
              <table className="w-full text-left text-sm">
                <tbody>
                  {pickerHits.map((d) => {
                    const id = districtKey(d.state, d.district);
                    const on = compareIds.includes(id);
                    return (
                      <tr key={id} className="border-b border-line/70">
                        <td className="px-4 py-2">
                          <div className="font-medium text-navy">{d.district}</div>
                          <div className="text-[11px] text-muted">{d.state}</div>
                        </td>
                        <td className="px-4 py-2 text-right">
                          <Button
                            variant={on ? "secondary" : "primary"}
                            className="text-xs"
                            onClick={() => toggleCompare(id)}
                          >
                            {on ? (
                              <>
                                <X className="h-3.5 w-3.5" /> Remove
                              </>
                            ) : (
                              <>
                                <Plus className="h-3.5 w-3.5" /> Add
                              </>
                            )}
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                  {!pickerHits.length && (
                    <tr>
                      <td className="px-4 py-6 text-center text-sm text-muted" colSpan={2}>
                        No districts match.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          {dossiers.length === 0 ? (
            <Card>
              <CardBody className="flex flex-col items-center gap-4 py-12 text-center">
                <div className="max-w-sm">
                  <div className="font-display text-xl font-semibold text-navy">
                    Shortlist is empty
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-muted">
                    Add 2–3 districts with the picker above, or pin them from Find while you
                    browse talukas.
                  </p>
                </div>
                <Link to="/scan">
                  <Button variant="primary">
                    Go to Find
                  </Button>
                </Link>
              </CardBody>
            </Card>
          ) : (
            <div className="grid gap-4 lg:grid-cols-3">
              {dossiers.map(({ d, feasibility }) => (
                <Card key={districtKey(d.state, d.district)} className="overflow-hidden">
                  <CardHeader
                    title={d.district}
                    subtitle={d.state || ""}
                    action={
                      <div className="flex items-center gap-2">
                        <CapsBadge band={feasibility.band} score={feasibility.score} />
                        <button
                          type="button"
                          className="rounded-md p-1 text-muted hover:bg-canvas hover:text-navy"
                          aria-label="Remove from compare"
                          onClick={() => toggleCompare(districtKey(d.state, d.district))}
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    }
                  />
                  <CardBody className="space-y-3">
                    <p className="text-sm text-muted">{feasibility.summary}</p>
                    {feasibility.pillars.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-start justify-between gap-2 rounded-lg bg-canvas px-3 py-2"
                      >
                        <div>
                          <div className="text-xs font-medium text-navy">{p.label}</div>
                          <div className="text-[11px] text-muted">{p.headline}</div>
                        </div>
                        <LevelPill level={p.level} />
                      </div>
                    ))}
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg border border-line p-2">
                        <div className="text-muted">
                          {isPellet ? "Pellet units" : "Demand"}
                        </div>
                        <div className="tabular font-semibold">
                          {isPellet
                            ? String(d.pelletUnitCount || 0)
                            : `${fmt(d.currentDemandTpd, 1)} TPD`}
                        </div>
                      </div>
                      <div className="rounded-lg border border-line p-2">
                        <div className="text-muted">Surplus</div>
                        <div className="tabular font-semibold">
                          {fmt(d.agroSurplusKtpa || d.netSurplusKtpa, 0)} KTPA
                        </div>
                      </div>
                      <div className="rounded-lg border border-line p-2">
                        <div className="text-muted">
                          {isPellet ? "CBG plants (context)" : "CBG plants"}
                        </div>
                        <div className="tabular font-semibold">{d.plantCount}</div>
                      </div>
                      <div className="rounded-lg border border-line p-2">
                        <div className="text-muted">Pipeline</div>
                        <div className="tabular font-semibold">
                          {d.pipelineDistanceKm != null
                            ? `${fmt(d.pipelineDistanceKm, 0)} km`
                            : "—"}
                        </div>
                      </div>
                    </div>
                    <Link
                      className="text-sm font-medium text-navy-2 hover:underline"
                      to={`/district?state=${encodeURIComponent(d.state || "")}&district=${encodeURIComponent(d.district || "")}`}
                    >
                      Open dossier →
                    </Link>
                  </CardBody>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : (
        <Card>
          <CardHeader
            title={isPellet ? "Closed pellet / briquette units" : "Registered CBG plants"}
            subtitle="Brownfield ranking for the active business mode"
          />
          <div className="max-h-[70vh] overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-white text-xs text-muted">
                <tr className="border-b border-line">
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">Asset</th>
                  <th className="px-3 py-2">Kind</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Capacity</th>
                  <th className="px-3 py-2">Score</th>
                  <th className="px-3 py-2">Why</th>
                </tr>
              </thead>
              <tbody>
                {maRows.map((r, i) => (
                  <tr key={`${r.kind}-${r.name}-${i}`} className="border-b border-line/70">
                    <td className="px-3 py-2 tabular text-muted">{i + 1}</td>
                    <td className="px-3 py-2">
                      <div className="font-medium">{r.name}</div>
                      <div className="text-[11px] text-muted">
                        {r.district}
                        {r.state ? `, ${r.state}` : ""}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-xs uppercase text-muted">{r.kind}</td>
                    <td className="px-3 py-2 text-xs">{r.status}</td>
                    <td className="px-3 py-2 tabular">
                      {r.capacityTpd != null ? `${fmt(r.capacityTpd, 1)} TPD` : "—"}
                    </td>
                    <td className="px-3 py-2 tabular font-semibold">{r.score}</td>
                    <td className="px-3 py-2 text-xs text-muted">
                      {r.reasons.slice(0, 2).join(" · ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
