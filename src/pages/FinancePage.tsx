import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Button, Card, CardBody, CardHeader, Fold, PageIntro, Stat } from "../components/ui";
import { useData } from "../lib/DataContext";
import { defaultMix, designPlant } from "../lib/plantDesign";
import { financePlant } from "../lib/plantFinance";
import { useInventory } from "../lib/plantInventory";
import { savePlantCase, syncMixToPool, usePlantCase } from "../lib/plantCase";
import { locationHref, siteKey } from "../lib/SiteContext";
import { useSiteCatchment } from "../lib/useSiteCatchment";
import { fmt, fmtCr } from "../lib/utils";

const SUBSIDY_KEY = "canopy.financeSubsidy.v1";

function readSubsidyToggles() {
  try {
    const raw = localStorage.getItem(SUBSIDY_KEY);
    if (!raw) return { central: false, state: false };
    const parsed = JSON.parse(raw) as { central?: boolean; state?: boolean };
    return { central: Boolean(parsed.central), state: Boolean(parsed.state) };
  } catch {
    return { central: false, state: false };
  }
}

export function FinancePage() {
  const { mode, loading, error, data } = useData();
  const { inventory } = useInventory();
  const { site, district, catchment, pool } = useSiteCatchment();
  const saved = usePlantCase();
  const [subsidy, setSubsidy] = useState(readSubsidyToggles);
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
      stateCode: district?.stateCode,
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
      centralSubsidy: subsidy.central,
      stateSubsidy: subsidy.state,
    });
  }, [design, district, inventory, subsidy.central, subsidy.state]);

  const setSubsidyToggle = (which: "central" | "state", on: boolean) => {
    setSubsidy((prev) => {
      const next = { ...prev, [which]: on };
      try {
        localStorage.setItem(SUBSIDY_KEY, JSON.stringify(next));
      } catch {
        /* ignore quota */
      }
      return next;
    });
  };

  if (loading) return <div className="py-16 text-center text-muted">Loading…</div>;
  if (error || !data) return <div className="py-16 text-center text-pass">{error || "No data"}</div>;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageIntro
        eyebrow={mode === "pellet" ? "Pellets & briquettes" : "Compressed biogas"}
        title="Finance"
        body="Subsidy, capex, and payback follow the selected location and the Technology Selection mix."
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
              Pin a location first. Finance then uses that catchment and the Technology Selection mix.
            </p>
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
          <Card>
            <CardHeader
              title="Subsidy"
              subtitle={
                design.product === "cbg"
                  ? "Central is the MoPNG capital subsidy. State is the capital subsidy for the selected state. Turn each one on to deduct it from capex and payback."
                  : "Central is the MNRE CFA, ₹9 lakh per TPH of demonstrated capacity divided by 0.66, capped at ₹45 lakh. State is the ₹4 lakh Gujarat P&M subsidy on the briquette sheet."
              }
            />
            <CardBody className="grid gap-3 md:grid-cols-2">
              <SubsidyToggle
                label="Central subsidy"
                detail={`${design.product === "cbg" ? "MoPNG" : "MNRE CFA"} · ₹ ${fmtCr(finance.centralSubsidyLakh)} Cr`}
                on={subsidy.central}
                onToggle={(on) => setSubsidyToggle("central", on)}
              />
              <SubsidyToggle
                label="State subsidy"
                detail={`${district.state} · ₹ ${fmtCr(finance.stateSubsidyLakh)} Cr`}
                on={subsidy.state}
                onToggle={(on) => setSubsidyToggle("state", on)}
              />
              <p className="text-xs text-muted md:col-span-2">
                {design.product === "cbg" ? (
                  <>
                    Eligible CBG share {fmt(finance.eligibleShare * 100, 0)}%. Organic MSW is outside the central subsidy.
                    {finance.statePolicy ? ` ${finance.statePolicy.note}.` : " No capital-subsidy rate is listed for this state on the costing sheet."}
                    {finance.statePolicy?.durationYears ? ` State capital subsidy is spread over ${finance.statePolicy.durationYears} years on the costing sheet; the full amount is deducted here.` : ""}
                  </>
                ) : (
                  <>The briquette sheet leaves subsidies off until a toggle is turned on. SGST refund and electricity-duty waiver stay outside this capex figure.</>
                )}
              </p>
            </CardBody>
          </Card>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Feedstock cost" value={`₹ ${fmtCr(finance.feedstockLakh)} Cr/year`} hint={`Weighted ₹ ${fmt(finance.weightedPrice, 0)}/t`} />
            <Stat
              label={finance.subsidyLakh > 0 ? "Net capex" : "Project capex"}
              value={`₹ ${fmtCr(finance.subsidyLakh > 0 ? finance.netCapexLakh : finance.capexLakh)} Cr`}
              hint={
                finance.subsidyLakh > 0
                  ? `Gross ₹ ${fmtCr(finance.capexLakh)} Cr · subsidy ₹ ${fmtCr(finance.subsidyLakh)} Cr`
                  : `Machines ₹ ${fmtCr(finance.machineLakh)} Cr`
              }
            />
            <Stat label="Annual EBITDA" value={`₹ ${fmtCr(finance.ebitdaLakh)} Cr`} hint={`Revenue ₹ ${fmtCr(finance.revenueLakh)} Cr`} />
            <Stat
              label="Simple payback"
              value={finance.paybackYears ? `${fmt(finance.paybackYears, 1)} years` : "No surplus"}
              hint={
                finance.subsidyLakh > 0
                  ? "On net capex after subsidy"
                  : finance.pricePass
                    ? "Feed price within cutoff"
                    : "Feed price above cutoff"
              }
            />
          </div>

          <details className="rounded-2xl border border-line/70 bg-card/90">
            <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-navy">
              Capex lines and feedstock bill
            </summary>
            <div className="space-y-4 px-4 pb-4">
          <Card>
            <CardHeader
              title={design.product === "cbg" ? "Plant capex" : "Plant and machinery"}
              subtitle={`${fmt(design.land.acres, 2)} acres · ${fmt(design.land.totalM2, 0)} m² plot from the Technology Selection land breakup`}
            />
            <CardBody className="overflow-x-auto p-0">
              <table className="w-full text-left text-sm">
                <thead className="text-[11px] uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-2">Section</th>
                    <th className="px-4 py-2">Machine</th>
                    <th className="px-4 py-2">Count</th>
                    <th className="px-4 py-2">Cost, INR Cr</th>
                  </tr>
                </thead>
                <tbody>
                  {(design.capexLines.length
                    ? design.capexLines.map((line) => ({ id: `${line.section}-${line.quantity}`, section: line.section, name: line.quantity, count: line.count, costLakh: line.costLakh }))
                    : design.machines
                  ).map((m) => (
                    <tr key={m.id} className="border-t border-line/60">
                      <td className="px-4 py-2 text-xs text-muted">{m.section}</td>
                      <td className="px-4 py-2 font-medium text-navy">{m.name}</td>
                      <td className="tabular px-4 py-2">{m.count}</td>
                      <td className="tabular px-4 py-2">{fmtCr(m.costLakh)}</td>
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
                    <th className="px-4 py-2">Cost, INR Cr</th>
                  </tr>
                </thead>
                <tbody>
                  {finance.lines.map((l) => (
                    <tr key={l.id} className="border-t border-line/60">
                      <td className="px-4 py-2 font-medium text-navy">{l.label}</td>
                      <td className="tabular px-4 py-2">{fmt(l.tonnes, 0)}</td>
                      <td className="tabular px-4 py-2">{fmt(l.price, 0)}</td>
                      <td className="tabular px-4 py-2">{fmtCr(l.costLakh)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardBody>
          </Card>
            </div>
          </details>

          <Fold title="Capital and operating result">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader
                title="Capital"
                subtitle={design.product === "cbg" ? "Package capex, without GST" : "P&M including 18% GST, plus engineering at 5%"}
              />
              <CardBody className="space-y-2 text-sm">
                <Row label={design.product === "cbg" ? "Equipment and packages" : "P&M including GST"} value={finance.machineLakh} />
                <Row
                  label={design.product === "cbg" ? "Land, digester civil, and other civil" : "Engineering, design, and approvals"}
                  value={finance.civilLakh}
                />
                <Row label="Total capex" value={finance.capexLakh} strong />
                {finance.centralOn ? <Row label="Central subsidy" value={-finance.centralSubsidyLakh} /> : null}
                {finance.stateOn ? <Row label="State subsidy" value={-finance.stateSubsidyLakh} /> : null}
                {finance.subsidyLakh > 0 ? <Row label="Net capex" value={finance.netCapexLakh} strong /> : null}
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
                {design.product === "cbg" || design.sbf ? <Row label="Repairs and maintenance" value={finance.rmLakh} /> : null}
                {design.sbf ? <Row label="Dryer" value={finance.dryerLakh} /> : null}
                {design.sbf ? <Row label="Land and shed rent" value={finance.rentLakh} /> : null}
                {design.sbf ? <Row label="Loaders" value={finance.loaderLakh} /> : null}
                {design.sbf ? <Row label="Product transport" value={finance.transportLakh} /> : null}
                {design.sbf ? <Row label="Other overheads" value={finance.overheadLakh} /> : null}
                {design.sbf ? <Row label="Corporate allocation" value={finance.corporateLakh} /> : null}
                <Row label="EBITDA" value={finance.ebitdaLakh} strong />
              </CardBody>
            </Card>
          </div>
          </Fold>

          <p className="text-xs text-muted">
            {design.product === "cbg"
              ? `State support rating: ${finance.govSupport || "not rated"}. High means a notified CBG policy with a capital or VGF incentive on the shortlist. Subsidy rupees are deducted only when the central or state toggle is on. SGST refund and electricity-duty waiver stay outside this capex figure.`
              : "Pellet and briquette EBITDA follows the Gujarat briquette workbook: feedstock, power, labour, repairs, dryer, rent, loaders, transport, overheads, and corporate allocation. Interest income on the workbook cash balance is left out. Subsidy rupees are deducted only when a toggle is on."}
          </p>
        </>
      )}
    </div>
  );
}

function SubsidyToggle({
  label,
  detail,
  on,
  onToggle,
}: {
  label: string;
  detail: string;
  on: boolean;
  onToggle: (on: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-line/80 bg-white/60 px-3 py-2.5">
      <div>
        <div className="text-sm font-semibold text-navy">{label}</div>
        <div className="text-xs text-muted">{detail}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={() => onToggle(!on)}
        className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${on ? "bg-navy text-white" : "border border-line bg-card text-muted"}`}
      >
        {on ? "On" : "Off"}
      </button>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-3 ${strong ? "font-semibold text-navy" : "text-muted"}`}>
      <span>{label}</span>
      <span className="tabular text-navy">{value < 0 ? "− " : ""}₹ {fmtCr(Math.abs(value))} Cr</span>
    </div>
  );
}
