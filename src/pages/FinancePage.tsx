import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Button, Card, CardBody, CardHeader, PageIntro, Stat } from "../components/ui";
import { useData } from "../lib/DataContext";
import { defaultMix, designPlant } from "../lib/plantDesign";
import { financePlant } from "../lib/plantFinance";
import { useInventory } from "../lib/plantInventory";
import { usePlantCase } from "../lib/plantCase";
import { locationHref, siteKey } from "../lib/SiteContext";
import { useSiteCatchment } from "../lib/useSiteCatchment";
import { fmt } from "../lib/utils";

export function FinancePage() {
  const { mode, loading, error, data } = useData();
  const { inventory } = useInventory();
  const { site, district, catchment, pool } = useSiteCatchment();
  const saved = usePlantCase();
  const key = siteKey(site);
  const product = mode === "pellet" ? (saved?.siteKey === key && saved.product === "briquette" ? "briquette" : "pellet") : "cbg";

  const design = useMemo(() => {
    if (!district || !pool.length) return null;
    const mix =
      saved?.siteKey === key && saved.mix.length && saved.product === product
        ? saved.mix
        : defaultMix(pool, product);
    return designPlant({
      product,
      mix,
      inv: inventory,
      targetOutputTpd: saved?.siteKey === key ? saved.targetOutputTpd : product === "cbg" ? 10 : 20,
    });
  }, [district, pool, inventory, product, saved, key]);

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
        body="The feedstock bill, capex, and payback follow the same selected location and mix as Technology Selection."
        action={
          <Link to="/technology">
            <Button variant="secondary">Edit technology mix</Button>
          </Link>
        }
      />

      {!site || !district || !catchment || !design || !finance ? (
        <Card>
          <CardBody>
            <p className="text-sm text-muted">
              Select a location first. Finance then uses that catchment and the Technology Selection mix.
            </p>
            <Link to="/location" className="mt-3 inline-block">
              <Button variant="primary">Open Location</Button>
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
