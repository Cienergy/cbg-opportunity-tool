import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { IndiaMap } from "../components/IndiaMap";
import { CapsBadge, Card, CardBody, CardHeader, Field, Input, LevelPill, Select } from "../components/ui";
import { useData } from "../lib/DataContext";
import { fmt, rankDistricts } from "../lib/feasibility";
import { cn } from "../lib/utils";

export function ScannerPage() {
  const { data, params, mode, loading, error, toggleCompare, compareIds } = useData();
  const [state, setState] = useState("");
  const [minScore, setMinScore] = useState(55);
  const [requirePipeline, setRequirePipeline] = useState(false);
  const [whitespace, setWhitespace] = useState(false);
  const [sugarOrBrownfield, setSugarOrBrownfield] = useState(false);
  const [view, setView] = useState<"districts" | "gas">("districts");

  const ranked = useMemo(() => {
    if (!data) return [];
    let rows = rankDistricts(data.districts, params, data.plants, mode);
    if (state) rows = rows.filter((r) => r.d.state === state);
    if (requirePipeline) rows = rows.filter((r) => r.d.flagNearestPipeline);
    if (whitespace) rows = rows.filter((r) => r.d.plantCount === 0 && (r.d.pelletUnitCount || 0) === 0);
    if (sugarOrBrownfield) {
      rows = rows.filter(
        (r) => (r.d.sugarMillCount || 0) > 0 || (r.d.closedPlantCount || 0) > 0
      );
    }
    return rows.filter((r) => r.feasibility.score >= minScore);
  }, [data, params, mode, state, minScore, requirePipeline, whitespace, sugarOrBrownfield]);

  const stateMetric = useMemo(() => {
    const m: Record<string, number> = {};
    for (const row of ranked) {
      if (!row.d.state) continue;
      m[row.d.state] = Math.max(m[row.d.state] || 0, row.feasibility.score);
    }
    return m;
  }, [ranked]);

  if (loading) return <div className="py-16 text-center text-muted">Scanning opportunities…</div>;
  if (error || !data) return <div className="py-16 text-center text-pass">{error || "No data"}</div>;

  const states = [...new Set(data.districts.map((d) => d.state).filter(Boolean))].sort() as string[];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-navy">Opportunity Scanner</h1>
          <p className="mt-1 text-sm text-muted">
            C–A–P–S shortlist · Cultivation · Available residue · Competition · Transport
          </p>
        </div>
        <div className="flex rounded-lg border border-line bg-white p-0.5 text-xs">
          <button
            type="button"
            className={cn("rounded-md px-3 py-1.5", view === "districts" ? "bg-navy text-white" : "text-muted")}
            onClick={() => setView("districts")}
          >
            Districts
          </button>
          <button
            type="button"
            className={cn("rounded-md px-3 py-1.5", view === "gas" ? "bg-navy text-white" : "text-muted")}
            onClick={() => setView("gas")}
          >
            GAs
          </button>
        </div>
      </div>

      <Card>
        <CardBody className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
          <Field label="State">
            <Select value={state} onChange={(e) => setState(e.target.value)}>
              <option value="">All India</option>
              {states.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Min C–A–P–S score">
            <Input type="number" value={minScore} onChange={(e) => setMinScore(Number(e.target.value))} />
          </Field>
          <label className="flex items-end gap-2 pb-2 text-sm text-muted">
            <input type="checkbox" checked={requirePipeline} onChange={(e) => setRequirePipeline(e.target.checked)} />
            Pipeline access
          </label>
          <label className="flex items-end gap-2 pb-2 text-sm text-muted">
            <input type="checkbox" checked={whitespace} onChange={(e) => setWhitespace(e.target.checked)} />
            Whitespace only
          </label>
          <label className="flex items-end gap-2 pb-2 text-sm text-muted">
            <input
              type="checkbox"
              checked={sugarOrBrownfield}
              onChange={(e) => setSugarOrBrownfield(e.target.checked)}
            />
            Sugar mill / brownfield
          </label>
          <div className="flex items-end text-xs text-muted">{ranked.length} matches</div>
        </CardBody>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
        <Card>
          <CardHeader title={`${ranked.length} districts`} subtitle="Ranked by C–A–P–S score" />
          <div className="max-h-[70vh] overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-white text-xs text-muted">
                <tr className="border-b border-line">
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">District</th>
                  <th className="px-3 py-2">Score</th>
                  <th className="px-3 py-2">Band</th>
                  <th className="px-3 py-2">C / A / P / S</th>
                  <th className="px-3 py-2">Surplus</th>
                  <th className="px-3 py-2">Compare</th>
                </tr>
              </thead>
              <tbody>
                {ranked.slice(0, 200).map(({ d, feasibility }, i) => {
                  const id = `${d.state}|${d.district}`;
                  return (
                    <tr key={id} className="border-b border-line/70 hover:bg-canvas/80">
                      <td className="px-3 py-2 tabular text-muted">{i + 1}</td>
                      <td className="px-3 py-2">
                        <Link
                          className="font-medium text-navy-2 hover:underline"
                          to={`/?state=${encodeURIComponent(d.state || "")}&district=${encodeURIComponent(d.district || "")}`}
                        >
                          {d.district}
                        </Link>
                        <div className="text-[11px] text-muted">{d.state}</div>
                      </td>
                      <td className="px-3 py-2 tabular font-semibold">{feasibility.score}</td>
                      <td className="px-3 py-2">
                        <CapsBadge band={feasibility.band} />
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-1">
                          {feasibility.pillars.map((p) => (
                            <LevelPill key={p.id} level={p.level} />
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-2 tabular">
                        {fmt(d.agroSurplusKtpa || d.netSurplusKtpa, 0)} KTPA
                      </td>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          className={cn(
                            "rounded border px-2 py-1 text-[11px]",
                            compareIds.includes(id) ? "border-navy bg-navy text-white" : "border-line text-muted"
                          )}
                          onClick={() => toggleCompare(id)}
                        >
                          {compareIds.includes(id) ? "Added" : "Add"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Choropleth" subtitle="State max C–A–P–S score in filter" />
            <CardBody>
              <IndiaMap
                selectedState={state || null}
                metricByState={stateMetric}
                onSelectState={(s) => setState(s || "")}
                height={360}
              />
            </CardBody>
          </Card>
          {view === "gas" && (
            <Card>
              <CardHeader title="Jump to GAs" subtitle="GA dossiers for offtake view" />
              <CardBody>
                <Link to="/gas" className="text-sm font-medium text-navy-2 hover:underline">
                  Open GA feasibility →
                </Link>
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
