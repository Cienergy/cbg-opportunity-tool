import { useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { KpiTiles, NoSiteState, Panel, SiteBand, StackedBars, type Segment } from "../components/Dashboard";
import { Button, Card, CardBody, CardHeader, Fold } from "../components/ui";
import { carbonForPlant } from "../lib/plantCarbon";
import { useData } from "../lib/DataContext";
import { defaultMix, designPlant } from "../lib/plantDesign";
import { useInventory } from "../lib/plantInventory";
import { savePlantCase, syncMixToPool, usePlantCase } from "../lib/plantCase";
import { siteKey } from "../lib/SiteContext";
import { useSiteCatchment } from "../lib/useSiteCatchment";
import { fmt } from "../lib/utils";

function inr(value: number) {
  return `₹ ${Math.round(value).toLocaleString("en-IN")}`;
}

export function CarbonPage() {
  const { mode, loading, error, data } = useData();
  const { inventory } = useInventory();
  const { site, district, catchment, pool } = useSiteCatchment();
  const saved = usePlantCase();
  const key = siteKey(site);
  const product = mode === "pellet" ? (saved?.siteKey === key && saved.product === "briquette" ? "briquette" : "pellet") : "cbg";
  const savedHere = saved?.siteKey === key && saved.product === product;
  const targetOutputTpd = savedHere ? saved.targetOutputTpd : product === "cbg" ? 10 : 20;

  const mix = useMemo(() => {
    if (!pool.length) return [];
    const savedMix =
      saved?.siteKey === key && saved.mix.length && saved.product === product
        ? saved.mix
        : defaultMix(pool, product);
    if (saved?.siteKey === key && saved.mix.length && saved.product === product) {
      return syncMixToPool(savedMix, pool, product, saved.poolAvail);
    }
    return savedMix;
  }, [pool, product, saved, key]);

  const design = useMemo(() => {
    if (!district || !mix.length) return null;
    return designPlant({
      product,
      mix,
      inv: inventory,
      targetOutputTpd,
      stateCode: district.stateCode,
    });
  }, [district, mix, inventory, product, targetOutputTpd]);

  useEffect(() => {
    if (!site || !mix.length) return;
    const poolAvail = Object.fromEntries(pool.map((row) => [row.id, row.availableKtpa]));
    const sameMix =
      saved?.siteKey === key &&
      saved.product === product &&
      saved.mix.length === mix.length &&
      saved.mix.every((line, i) => line.id === mix[i].id && Math.abs(line.useKtpa - mix[i].useKtpa) < 0.001);
    const samePool =
      saved?.poolAvail &&
      pool.every((row) => Math.abs((saved.poolAvail?.[row.id] ?? -1) - row.availableKtpa) < 0.001);
    if (sameMix && samePool) return;
    savePlantCase({
      state: site.state,
      district: site.district,
      siteKey: key,
      product,
      mix,
      targetOutputTpd,
      poolAvail,
    });
  }, [site, key, product, mix, pool, saved, targetOutputTpd]);

  const carbon = useMemo(() => {
    if (!design || !site) return null;
    return carbonForPlant(design, site.radiusKm);
  }, [design, site]);

  if (loading) return <div className="py-16 text-center text-muted">Loading…</div>;
  if (error || !data) return <div className="py-16 text-center text-pass">{error || "No data"}</div>;

  if (!site || !district || !catchment || !design || !carbon) return <NoSiteState page="Carbon credits" />;

  const t = (v: number) => `${fmt(v, 0)} tCO2e`;
  const BASE_COLORS = ["#2f5d42", "#3d7a55", "#6f9f7f", "#93bca0", "#b8d3c0", "#d4e4dc"];
  const PROJECT_COLORS = ["#7a6a1f", "#a68a2e", "#c7a14a", "#dcbf72", "#e9d7a6", "#f1e6c6"];
  const projectSegments: Segment[] = [
    ...carbon.projectLines.map((line, i) => ({ label: line.label, value: line.tco2e, color: PROJECT_COLORS[i % PROJECT_COLORS.length] })),
    { label: carbon.product === "cbg" ? "Methane leakage" : "Leakage and uncertainty", value: carbon.leakageT, color: "#b54a3a" },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <SiteBand
        site={site}
        eyebrow={mode === "pellet" ? "Pellets & briquettes" : "Compressed biogas"}
        title="Carbon credits"
        facts={[`${site.radiusKm} km catchment`, design.route, `${fmt(design.outputTpd, 1)} ${design.outputUnit}`]}
        actions={
          <Link to="/technology">
            <Button variant="secondary" className="rounded-full">
              Edit technology mix
            </Button>
          </Link>
        }
      />

      <KpiTiles
        items={[
          {
            label: carbon.product === "cbg" ? "Net credits" : "Issuable credits",
            value: t(carbon.issuable),
            hint: `${fmt(carbon.annualOutputT, 0)} ${carbon.outputUnit}/year`,
            tone: carbon.issuable > 0 ? "good" : "warn",
          },
          {
            label: "Credits per tonne",
            value: carbon.creditsPerT.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
            hint: carbon.product === "cbg" ? "Net avoided per t CBG" : "Issuable credits per t product",
          },
          { label: "Credit revenue", value: inr(carbon.revenueInr), hint: `₹ ${fmt(carbon.priceInr, 0)} per credit` },
          { label: "Baseline", value: t(carbon.baselineT), hint: `Project ${fmt(carbon.projectT, 0)} · leakage ${fmt(carbon.leakageT, 0)}` },
        ]}
      />

      <Panel
        title="Where the credits come from"
        subtitle={
          carbon.product === "cbg"
            ? "Credits are the baseline emissions avoided, less what the plant itself emits and leaks, in tCO2e per year."
            : "Credits are the coal emissions displaced, less project emissions and the leakage allowance, in tCO2e per year."
        }
      >
        <StackedBars
          format={t}
          rows={[
            {
              label: "Baseline avoided",
              total: carbon.baselineT,
              segments: carbon.baselineLines.map((line, i) => ({ label: line.label, value: line.tco2e, color: BASE_COLORS[i % BASE_COLORS.length] })),
            },
            { label: "Project emissions and leakage", total: carbon.projectT + carbon.leakageT, segments: projectSegments },
            {
              label: carbon.product === "cbg" ? "Net credits" : "Issuable credits",
              total: Math.max(0, carbon.issuable),
              segments: [{ label: "Credits", value: Math.max(0, carbon.issuable), color: "#14241a" }],
            },
          ]}
        />
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Project emissions" subtitle={`${fmt(carbon.projectT, 0)} tCO2e/year`} />
          <CardBody className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <tbody>
                {carbon.projectLines.map((line) => (
                  <tr key={line.label} className="border-t border-line/60">
                    <td className="px-4 py-2">
                      <div className="font-medium text-navy">{line.label}</div>
                      <div className="text-xs text-muted">{line.detail}</div>
                    </td>
                    <td className="tabular px-4 py-2 text-right">{fmt(line.tco2e, 1)}</td>
                  </tr>
                ))}
                <tr className="border-t border-line/60">
                  <td className="px-4 py-2">
                    <div className="font-medium text-navy">
                      {carbon.product === "cbg" ? "Methane leakage" : "Leakage and uncertainty"}
                    </div>
                    <div className="text-xs text-muted">
                      {carbon.product === "cbg"
                        ? "1.35% methane loss, 97% purity, GWP 28"
                        : "5% of gross emission reductions"}
                    </div>
                  </td>
                  <td className="tabular px-4 py-2 text-right">{fmt(carbon.leakageT, 1)}</td>
                </tr>
              </tbody>
            </table>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Baseline" subtitle={`${fmt(carbon.baselineT, 0)} tCO2e/year`} />
          <CardBody className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <tbody>
                {carbon.baselineLines.map((line) => (
                  <tr key={line.label} className="border-t border-line/60">
                    <td className="px-4 py-2">
                      <div className="font-medium text-navy">{line.label}</div>
                      <div className="text-xs text-muted">{line.detail}</div>
                    </td>
                    <td className="tabular px-4 py-2 text-right">{fmt(line.tco2e, 1)}</td>
                  </tr>
                ))}
                <tr className="border-t border-line/60">
                  <td className="px-4 py-2 font-medium text-navy">Net avoided</td>
                  <td className="tabular px-4 py-2 text-right">{fmt(carbon.netT, 1)}</td>
                </tr>
              </tbody>
            </table>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Feedstock" subtitle="Tonnes follow the Technology Selection mix." />
        <CardBody className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="text-[11px] uppercase tracking-wide text-muted">
              <tr>
                <th className="px-4 py-2">Feed</th>
                <th className="px-4 py-2">Tonnes/year</th>
                <th className="px-4 py-2">Share</th>
                <th className="px-4 py-2">Baseline</th>
                {carbon.product === "cbg" ? <th className="px-4 py-2">Avoidance norm</th> : null}
              </tr>
            </thead>
            <tbody>
              {carbon.feeds.map((row) => (
                <tr key={row.id} className="border-t border-line/60">
                  <td className="px-4 py-2 font-medium text-navy">{row.label}</td>
                  <td className="tabular px-4 py-2">{fmt(row.tonnes, 0)}</td>
                  <td className="tabular px-4 py-2">{fmt(row.share * 100, 1)}%</td>
                  <td className="px-4 py-2">{row.baseline}</td>
                  {carbon.product === "cbg" ? <td className="px-4 py-2 text-muted">{row.avoidance}</td> : null}
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>

      <Fold title="Sheet basis">
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
          {carbon.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
          {carbon.product === "cbg" ? (
            <li>Revenue after the 10% handling loss is {inr(carbon.revenueAfterLossInr)}.</li>
          ) : (
            <li>
              Five-year issuable credits are {fmt(carbon.issuable * 5, 0)} tCO2e, with revenue {inr(carbon.revenueInr * 5)}.
            </li>
          )}
        </ul>
      </Fold>
    </div>
  );
}
