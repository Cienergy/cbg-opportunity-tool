import { useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { Button, Card, CardBody, CardHeader, Fold, PageIntro, Stat } from "../components/ui";
import { carbonForPlant } from "../lib/plantCarbon";
import { useData } from "../lib/DataContext";
import { defaultMix, designPlant } from "../lib/plantDesign";
import { useInventory } from "../lib/plantInventory";
import { savePlantCase, syncMixToPool, usePlantCase } from "../lib/plantCase";
import { locationHref, siteKey } from "../lib/SiteContext";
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

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageIntro
        eyebrow="Carbon Tracing & Accounting"
        title="Carbon credits"
        body={
          mode === "pellet"
            ? "Issuable credits follow the Gujarat briquette carbon sheet and this location’s plant case."
            : "Net avoided emissions follow the CBG costing carbon sheets and this location’s plant case."
        }
        action={
          <Link to="/technology">
            <Button variant="secondary">Edit technology mix</Button>
          </Link>
        }
      />

      {!site || !district || !catchment || !design || !carbon ? (
        <Card>
          <CardBody>
            <p className="text-sm text-muted">Pin a location first. Carbon credits then use that catchment and the Technology Selection mix.</p>
            <Link to="/suitability/feedstock" className="mt-3 inline-block">
              <Button variant="primary">Open Location Suitability</Button>
            </Link>
          </CardBody>
        </Card>
      ) : (
        <>
          <p className="text-sm text-navy">
            {site.label} · {district.district}, {district.state} · {site.radiusKm} km · {design.route} ·{" "}
            {fmt(design.outputTpd, 1)} {design.outputUnit}
            {" · "}
            <Link to={locationHref(site)} className="font-semibold text-leaf">
              Change location
            </Link>
          </p>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label={carbon.product === "cbg" ? "Net credits" : "Issuable credits"}
              value={`${fmt(carbon.issuable, 0)} tCO2e`}
              hint={`${fmt(carbon.annualOutputT, 0)} ${carbon.outputUnit}/year`}
            />
            <Stat
              label="Credits per tonne"
              value={carbon.creditsPerT.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              hint={carbon.product === "cbg" ? "Net avoided per t CBG" : "Issuable credits per t product"}
            />
            <Stat
              label="Credit revenue"
              value={inr(carbon.revenueInr)}
              hint={`₹ ${fmt(carbon.priceInr, 0)} per credit`}
            />
            <Stat
              label="Baseline"
              value={`${fmt(carbon.baselineT, 0)} tCO2e`}
              hint={`Project ${fmt(carbon.projectT, 0)} · leakage ${fmt(carbon.leakageT, 0)}`}
            />
          </div>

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
        </>
      )}
    </div>
  );
}
