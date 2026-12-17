import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Button, CapsBadge, Card, CardBody, CardHeader, LevelPill } from "../components/ui";
import { useData } from "../lib/DataContext";
import { assessDistrict, fmt, scoreMaPlant } from "../lib/feasibility";
import { districtKey } from "../lib/feasibility";
import { cn } from "../lib/utils";

export function ComparePage() {
  const { data, params, mode, compareIds, clearCompare, loading, error } = useData();
  const [tab, setTab] = useState<"compare" | "ma">("compare");

  const selected = useMemo(() => {
    if (!data) return [];
    return compareIds
      .map((id) => data.districts.find((d) => districtKey(d.state, d.district) === id))
      .filter(Boolean);
  }, [data, compareIds]);

  const dossiers = useMemo(() => {
    if (!data) return [];
    return selected.map((d) => ({
      d: d!,
      feasibility: assessDistrict(d!, params, data.plants, null, mode),
    }));
  }, [selected, data, params, mode]);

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

  if (loading) return <div className="py-16 text-center text-muted">Loading compare desk…</div>;
  if (error || !data) return <div className="py-16 text-center text-pass">{error || "No data"}</div>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-navy">Compare</h1>
          <p className="mt-1 text-sm text-muted">
            Side-by-side districts for{" "}
            <span className="font-medium text-navy">
              {mode === "pellet" ? "pellets" : "CBG"}
            </span>
            , plus brownfield targets for the same mode
          </p>
        </div>
        <div className="flex rounded-lg border border-line bg-white p-0.5 text-xs">
          <button
            type="button"
            className={cn("rounded-md px-3 py-1.5", tab === "compare" ? "bg-navy text-white" : "text-muted")}
            onClick={() => setTab("compare")}
          >
            Compare
          </button>
          <button
            type="button"
            className={cn("rounded-md px-3 py-1.5", tab === "ma" ? "bg-navy text-white" : "text-muted")}
            onClick={() => setTab("ma")}
          >
            Brownfield / M&A
          </button>
        </div>
      </div>

      {tab === "compare" ? (
        dossiers.length === 0 ? (
          <Card>
            <CardBody className="space-y-3 py-10 text-center">
              <div className="text-sm text-muted">
                Add 2–3 districts from Find location, then return here.
              </div>
              <Link to="/scan">
                <Button variant="primary">Find location</Button>
              </Link>
            </CardBody>
          </Card>
        ) : (
          <div className="space-y-3">
            <div className="flex justify-end">
              <Button variant="ghost" onClick={clearCompare}>
                Clear selection
              </Button>
            </div>
            <div className="grid gap-4 lg:grid-cols-3">
              {dossiers.map(({ d, feasibility }) => (
                <Card key={`${d.state}-${d.district}`}>
                  <CardHeader
                    title={d.district}
                    subtitle={d.state || ""}
                    action={<CapsBadge band={feasibility.band} score={feasibility.score} />}
                  />
                  <CardBody className="space-y-3">
                    <div className="text-sm text-muted">{feasibility.summary}</div>
                    {feasibility.pillars.map((p) => (
                      <div key={p.id} className="flex items-start justify-between gap-2 rounded-lg bg-canvas px-3 py-2">
                        <div>
                          <div className="text-xs font-medium text-navy">{p.label}</div>
                          <div className="text-[11px] text-muted">{p.headline}</div>
                        </div>
                        <LevelPill level={p.level} />
                      </div>
                    ))}
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg border border-line p-2">
                        <div className="text-muted">Demand</div>
                        <div className="tabular font-semibold">{fmt(d.currentDemandTpd, 1)} TPD</div>
                      </div>
                      <div className="rounded-lg border border-line p-2">
                        <div className="text-muted">Surplus</div>
                        <div className="tabular font-semibold">{fmt(d.netSurplusKtpa, 0)} KTPA</div>
                      </div>
                      <div className="rounded-lg border border-line p-2">
                        <div className="text-muted">Sugar mills</div>
                        <div className="tabular font-semibold">{d.sugarMillCount || 0}</div>
                      </div>
                      <div className="rounded-lg border border-line p-2">
                        <div className="text-muted">Closed plants</div>
                        <div className="tabular font-semibold">{d.closedPlantCount || 0}</div>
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
          </div>
        )
      ) : (
        <Card>
          <CardHeader
            title={mode === "pellet" ? "Closed pellet / briquette units" : "Registered CBG plants"}
            subtitle={
              mode === "pellet"
                ? "Brownfield targets for pellets mode"
                : "Brownfield / M&A ranking for CBG mode"
            }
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
                    <td className="px-3 py-2 tabular">{r.capacityTpd != null ? `${fmt(r.capacityTpd, 1)} TPD` : "—"}</td>
                    <td className="px-3 py-2 tabular font-semibold">{r.score}</td>
                    <td className="px-3 py-2 text-xs text-muted">{r.reasons.slice(0, 2).join(" · ")}</td>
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
