import { Button, Card, CardBody, CardHeader, Field, Input, PageIntro } from "../components/ui";
import { useData } from "../lib/DataContext";
import type { ControlParams } from "../lib/types";

export function ThresholdsPage() {
  const { data, params, setParams, resetParams, mode, loading, error } = useData();

  if (loading) return <div className="py-16 text-center text-muted">Loading…</div>;
  if (error || !data) return <div className="py-16 text-center text-pass">{error || "No data"}</div>;

  const set = (key: keyof ControlParams, value: number) => setParams({ ...params, [key]: value });
  const setCbgWeight = (key: keyof ControlParams["pillarWeightsCbg"], value: number) =>
    setParams({ ...params, pillarWeightsCbg: { ...params.pillarWeightsCbg, [key]: value } });
  const setPelletWeight = (key: keyof ControlParams["pillarWeightsPellet"], value: number) =>
    setParams({ ...params, pillarWeightsPellet: { ...params.pillarWeightsPellet, [key]: value } });

  const isPellet = mode === "pellet";

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageIntro
        eyebrow="Screening"
        title="Screening gates"
        body={
          <>
            Screening gates for{" "}
            <span className="font-semibold text-navy">
              {isPellet ? "Pellets & briquettes" : "CBG"}
            </span>
            . Switch business mode in the rail to edit the other set.
          </>
        }
      />

      <Card>
        <CardHeader
          title={isPellet ? "Pellet screening gates" : "CBG screening gates"}
          subtitle="Shared surplus / pipeline knobs · mode-specific demand"
        />
        <CardBody className="grid gap-3 md:grid-cols-2">
          {!isPellet && (
            <>
              <Field label="Minimum current CBG demand (TPD)">
                <Input
                  type="number"
                  step="0.1"
                  value={params.netCbgDemandTpd}
                  onChange={(e) => set("netCbgDemandTpd", Number(e.target.value))}
                />
              </Field>
              <Field label="Minimum estimated 5Y demand (TPD)">
                <Input
                  type="number"
                  step="0.1"
                  value={params.netEstDemand5yTpd}
                  onChange={(e) => set("netEstDemand5yTpd", Number(e.target.value))}
                />
              </Field>
            </>
          )}
          <Field label="Minimum biomass surplus (KTPA)">
            <Input
              type="number"
              step="1"
              value={params.netBiomassSurplusKtpa}
              onChange={(e) => set("netBiomassSurplusKtpa", Number(e.target.value))}
            />
          </Field>
          {!isPellet && (
            <Field label="Nearby GAs in offtake catchment">
              <Input
                type="number"
                min={0}
                max={20}
                value={params.nearbyGaLimit}
                onChange={(e) => set("nearbyGaLimit", Number(e.target.value))}
              />
            </Field>
          )}
          <Field label="Direct injection pipeline distance (km)">
            <Input
              type="number"
              value={params.pipelineDirectKm}
              onChange={(e) => set("pipelineDirectKm", Number(e.target.value))}
            />
          </Field>
          <Field label="Cascade reach pipeline distance (km)">
            <Input
              type="number"
              value={params.pipelineCascadeKm}
              onChange={(e) => set("pipelineCascadeKm", Number(e.target.value))}
            />
          </Field>
          {isPellet ? (
            <Field label="Sawdust collection efficiency (%)">
              <Input
                type="number"
                min={0}
                max={100}
                value={params.sawdustCollectionPct}
                onChange={(e) => set("sawdustCollectionPct", Number(e.target.value))}
              />
            </Field>
          ) : (
            <Field label="Competitor default TPD (unpublished)">
              <Input
                type="number"
                value={params.competitorDefaultTpd}
                onChange={(e) => set("competitorDefaultTpd", Number(e.target.value))}
              />
            </Field>
          )}
        </CardBody>
      </Card>

      {isPellet ? (
        <Card>
          <CardHeader
            title="Pellet pillar weights (%)"
            subtitle="Offtake · Surplus · Competition · Logistics"
          />
          <CardBody className="grid gap-3 md:grid-cols-4">
            {(["offtake", "surplus", "competition", "logistics"] as const).map((k) => (
              <Field key={k} label={k}>
                <Input
                  type="number"
                  value={params.pillarWeightsPellet[k]}
                  onChange={(e) => setPelletWeight(k, Number(e.target.value))}
                />
              </Field>
            ))}
          </CardBody>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader
              title="CBG pillar weights (%)"
              subtitle="Demand · Biomass · Pipeline · Competition"
            />
            <CardBody className="grid gap-3 md:grid-cols-4">
              {(["demand", "biomass", "pipeline", "competition"] as const).map((k) => (
                <Field key={k} label={k}>
                  <Input
                    type="number"
                    value={params.pillarWeightsCbg[k]}
                    onChange={(e) => setCbgWeight(k, Number(e.target.value))}
                  />
                </Field>
              ))}
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="CBG status filter"
              subtitle="Which plant statuses count as competition"
            />
            <CardBody className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {[
                  "Functional",
                  "Completed",
                  "Under Construction",
                  "Yet to start construction",
                ].map((status) => {
                  const on = params.cbgStatuses.includes(status);
                  return (
                    <button
                      key={status}
                      type="button"
                      className={
                        on
                          ? "rounded-full bg-navy px-3 py-1 text-xs text-white"
                          : "rounded-full border border-line px-3 py-1 text-xs text-muted"
                      }
                      onClick={() => {
                        const next = on
                          ? params.cbgStatuses.filter((s) => s !== status)
                          : [...params.cbgStatuses, status];
                        setParams({
                          ...params,
                          cbgStatuses: next.length ? next : ["Functional"],
                        });
                      }}
                    >
                      {status}
                    </button>
                  );
                })}
              </div>
              <Button
                variant="secondary"
                onClick={() =>
                  setParams({
                    ...params,
                    cbgStatuses: [
                      "Functional",
                      "Completed",
                      "Under Construction",
                      "Yet to start construction",
                    ],
                  })
                }
              >
                Include all registered statuses
              </Button>
            </CardBody>
          </Card>
        </>
      )}

      <div className="flex gap-2">
        <Button variant="primary" onClick={resetParams}>
          Reset to defaults
        </Button>
      </div>
    </div>
  );
}
