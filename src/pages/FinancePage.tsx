import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Button, Card, CardBody, CardHeader, PageIntro, Stat } from "../components/ui";
import { useData } from "../lib/DataContext";
import { districtFeedPool } from "../lib/districtFeed";
import { defaultMix, designPlant } from "../lib/plantDesign";
import { financePlant } from "../lib/plantFinance";
import { useInventory } from "../lib/plantInventory";
import { loadPlantCase } from "../lib/plantCase";
import { findDistrictInState } from "../lib/types";
import { fmt } from "../lib/utils";

export function FinancePage() {
  const { data, mode, loading, error } = useData();
  const { inventory } = useInventory();
  const [params] = useSearchParams();
  const saved = loadPlantCase();

  const state = params.get("state") || saved?.state || "";
  const districtName = params.get("district") || saved?.district || "";
  const product = mode === "pellet" ? (saved?.product === "briquette" ? "briquette" : "pellet") : "cbg";

  const district = data && state && districtName ? findDistrictInState(data.districts, state, districtName) : null;

  const design = useMemo(() => {
    if (!data || !district) return null;
    const pool = districtFeedPool(data, district, inventory);
    const mix =
      saved?.state === state && saved?.district === districtName && saved.mix.length
        ? saved.mix
        : defaultMix(pool, product);
    return designPlant({
      product,
      mix,
      inv: inventory,
      targetOutputTpd: saved?.targetOutputTpd ?? (product === "cbg" ? 10 : 20),
    });
  }, [data, district, inventory, product, saved, state, districtName]);

  const finance = useMemo(() => {
    if (!design || !district) return null;
    return financePlant({
      design,
      state: district.state,
      stateCode: district.stateCode,
      govSupport: district.govSupport,
      inv: inventory,
    });
  }, [design, district, inventory]);

  if (loading) return <div className="py-16 text-center text-muted">Loading…</div>;
  if (error || !data) return <div className="py-16 text-center text-pass">{error || "No data"}</div>;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageIntro
        eyebrow={mode === "pellet" ? "Pellets & briquettes" : "Compressed biogas"}
        title="Finance"
        body="Feedstock cost uses the shortlist state prices. Machine cost, power, labour, and selling price come from Inventory & Setting."
        action={
          <Link to={`/plant?state=${encodeURIComponent(state)}&district=${encodeURIComponent(districtName)}`}>
            <Button variant="secondary">Edit plant mix</Button>
          </Link>
        }
      />

      {!district || !design || !finance ? (
        <Card>
          <CardBody>
            <p className="text-sm text-muted">Open Plant, choose a district, and set the feedstock combination. Finance reads that case.</p>
            <Link to="/plant" className="mt-3 inline-block">
              <Button variant="primary">Go to Plant</Button>
            </Link>
          </CardBody>
        </Card>
      ) : (
        <>
          <p className="text-sm text-navy">
            {district.district}, {district.state} · {design.route} · {fmt(design.outputTpd, 1)} {design.outputUnit}
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Feedstock cost" value={`₹ ${fmt(finance.feedstockLakh, 1)} lakh/year`} hint={`Weighted ₹ ${fmt(finance.weightedPrice, 0)}/t`} />
            <Stat label="Project capex" value={`₹ ${fmt(finance.capexLakh, 0)} lakh`} hint={`Machines ₹ ${fmt(finance.machineLakh, 0)} lakh`} />
            <Stat label="Annual EBITDA" value={`₹ ${fmt(finance.ebitdaLakh, 0)} lakh`} hint={`Revenue ₹ ${fmt(finance.revenueLakh, 0)} lakh`} />
            <Stat
              label="Simple payback"
              value={finance.paybackYears ? `${fmt(finance.paybackYears, 1)} years` : "No surplus"}
              hint={finance.pricePass ? "Feed price within cutoff" : "Feed price above cutoff"}
            />
          </div>

          <Card>
            <CardHeader title="Feedstock bill" subtitle={`State code ${finance.stateCode}. Cutoff ₹ ${fmt(inventory.priceCutoff, 0)}/t.`} />
            <CardBody className="overflow-x-auto p-0">
              <table className="w-full text-left text-sm">
                <thead className="text-[11px] uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-2">Feed</th>
                    <th className="px-4 py-2">Tonnes/year</th>
                    <th className="px-4 py-2">INR/t</th>
                    <th className="px-4 py-2">Cost, INR lakh</th>
                  </tr>
                </thead>
                <tbody>
                  {finance.lines.map((l) => (
                    <tr key={l.id} className="border-t border-line/60">
                      <td className="px-4 py-2 font-medium text-navy">{l.label}</td>
                      <td className="tabular px-4 py-2">{fmt(l.tonnes, 0)}</td>
                      <td className="tabular px-4 py-2">{fmt(l.price, 0)}</td>
                      <td className="tabular px-4 py-2">{fmt(l.costLakh, 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardBody>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title="Capital" subtitle="Machine costs are indicative planning rates" />
              <CardBody className="space-y-2 text-sm">
                <Row label="Machines and tanks" value={finance.machineLakh} />
                <Row label={`Civil and installation (${fmt(inventory.civilPct * 100, 0)}%)`} value={finance.civilLakh} />
                <Row label="Total capex" value={finance.capexLakh} strong />
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Annual operating result" subtitle="Excludes interest, tax, and depreciation" />
              <CardBody className="space-y-2 text-sm">
                <Row label="Product revenue" value={finance.productRevenueLakh} />
                {design.product === "cbg" ? <Row label="FOM revenue" value={finance.fomRevenueLakh} /> : null}
                <Row label="Feedstock" value={finance.feedstockLakh} />
                <Row label="Power" value={finance.powerLakh} />
                <Row label="Labour" value={finance.labourLakh} />
                <Row label="EBITDA" value={finance.ebitdaLakh} strong />
              </CardBody>
            </Card>
          </div>

          <p className="text-xs text-muted">
            State support rating: {finance.govSupport || "not rated"}. High means a notified CBG policy with a capital or VGF incentive on the shortlist. No subsidy rupee amount is deducted here.
          </p>
        </>
      )}
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-3 ${strong ? "font-semibold text-navy" : "text-muted"}`}>
      <span>{label}</span>
      <span className="tabular text-navy">₹ {fmt(value, 1)} lakh</span>
    </div>
  );
}
