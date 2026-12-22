import { useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { Button, Card, CardBody, CardHeader, PageIntro, Stat } from "../components/ui";
import { useData } from "../lib/DataContext";
import { defaultMix, designPlant } from "../lib/plantDesign";
import { financePlant } from "../lib/plantFinance";
import { useInventory } from "../lib/plantInventory";
import { savePlantCase, syncMixToPool, usePlantCase } from "../lib/plantCase";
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
            <CardHeader
              title={design.product === "cbg" ? "Plant capex" : "Machine and tank cost"}
              subtitle={`${fmt(design.land.acres, 2)} acres · ${fmt(design.land.totalM2, 0)} m² plot from the Technology Selection land breakup`}
            />
            <CardBody className="overflow-x-auto p-0">
              <table className="w-full text-left text-sm">
                <thead className="text-[11px] uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-2">Section</th>
                    <th className="px-4 py-2">Machine</th>
                    <th className="px-4 py-2">Count</th>
                    <th className="px-4 py-2">Cost, INR lakh</th>
                  </tr>
                </thead>
                <tbody>
                  {(design.product === "cbg" && design.capexLines.length
                    ? design.capexLines.map((line) => ({ id: line.section, section: line.section, name: line.quantity, count: line.count, costLakh: line.costLakh }))
                    : design.machines
                  ).map((m) => (
                    <tr key={m.id} className="border-t border-line/60">
                      <td className="px-4 py-2 text-xs text-muted">{m.section}</td>
                      <td className="px-4 py-2 font-medium text-navy">{m.name}</td>
                      <td className="tabular px-4 py-2">{m.count}</td>
                      <td className="tabular px-4 py-2">{fmt(m.costLakh, 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardBody>
          </Card>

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
              <CardHeader
                title="Capital"
                subtitle={design.product === "cbg" ? "Package capex, without GST" : "Machine costs are indicative planning rates"}
              />
              <CardBody className="space-y-2 text-sm">
                <Row label={design.product === "cbg" ? "Equipment and packages" : "Machines and tanks"} value={finance.machineLakh} />
                <Row
                  label={design.product === "cbg" ? "Land, digester civil, and other civil" : `Civil and installation (${fmt(inventory.civilPct * 100, 0)}%)`}
                  value={finance.civilLakh}
                />
                <Row label="Total capex" value={finance.capexLakh} strong />
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Annual operating result" subtitle="Excludes interest, tax, and depreciation" />
              <CardBody className="space-y-2 text-sm">
                <Row label="Product revenue" value={finance.productRevenueLakh} />
                {design.product === "cbg" ? <Row label="FOM revenue" value={finance.fomRevenueLakh} /> : null}
                {design.product === "cbg" ? <Row label="Liquid fertiliser revenue" value={finance.lfomRevenueLakh} /> : null}
                <Row label="Feedstock" value={finance.feedstockLakh} />
                <Row label="Power" value={finance.powerLakh} />
                <Row label="Labour" value={finance.labourLakh} />
                {design.product === "cbg" ? <Row label="Repairs and maintenance" value={finance.rmLakh} /> : null}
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
