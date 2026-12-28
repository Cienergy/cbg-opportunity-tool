import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  KpiTiles,
  NoSiteState,
  PaybackChart,
  Panel,
  SiteBand,
  StackedBars,
  Switch,
  Waterfall,
  type Segment,
  type WaterfallStep,
} from "../components/Dashboard";
import { Button, Card, CardBody, CardHeader, Fold } from "../components/ui";
import { useData } from "../lib/DataContext";
import { defaultMix, designPlant } from "../lib/plantDesign";
import { financePlant } from "../lib/plantFinance";
import { useInventory } from "../lib/plantInventory";
import { savePlantCase, syncMixToPool, usePlantCase } from "../lib/plantCase";
import { siteKey } from "../lib/SiteContext";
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

  if (!site || !district || !catchment || !design || !finance) return <NoSiteState page="Financial Modelling" />;

  const cr = (lakh: number) => `₹ ${fmtCr(lakh)} Cr`;
  const isCbg = design.product === "cbg";
  const capexShown = finance.subsidyLakh > 0 ? finance.netCapexLakh : finance.capexLakh;
  const steps: WaterfallStep[] = [
    { label: isCbg ? "CBG revenue" : "Product revenue", value: finance.productRevenueLakh, kind: "in" as const },
    ...(isCbg
      ? [
          { label: "FOM revenue", value: finance.fomRevenueLakh, kind: "in" as const },
          { label: "Liquid fertiliser", value: finance.lfomRevenueLakh, kind: "in" as const },
        ]
      : []),
    { label: "Feedstock", value: -finance.feedstockLakh, kind: "out" as const },
    { label: "Power", value: -finance.powerLakh, kind: "out" as const },
    { label: "Labour", value: -finance.labourLakh, kind: "out" as const },
    ...(isCbg || design.sbf ? [{ label: "Repairs and maintenance", value: -finance.rmLakh, kind: "out" as const }] : []),
    ...(design.sbf
      ? [
          { label: "Dryer", value: -finance.dryerLakh, kind: "out" as const },
          { label: "Land and shed rent", value: -finance.rentLakh, kind: "out" as const },
          { label: "Loaders", value: -finance.loaderLakh, kind: "out" as const },
          { label: "Product transport", value: -finance.transportLakh, kind: "out" as const },
          { label: "Other overheads", value: -finance.overheadLakh, kind: "out" as const },
          { label: "Corporate allocation", value: -finance.corporateLakh, kind: "out" as const },
        ]
      : []),
    { label: "EBITDA", value: finance.ebitdaLakh, kind: "total" as const },
  ].filter((step) => step.kind === "total" || Math.abs(step.value) > 0.0001);

  const capexSegments: Segment[] = [
    { label: isCbg ? "Equipment and packages" : "P&M including GST", value: finance.machineLakh, color: "#2f5d42" },
    {
      label: isCbg ? "Land, digester civil, other civil" : "Engineering and approvals",
      value: finance.civilLakh,
      color: "#93bca0",
    },
  ];
  const subsidySegments: Segment[] = [
    { label: "Net capex", value: finance.netCapexLakh, color: "#14241a" },
    ...(finance.centralOn ? [{ label: "Central subsidy", value: finance.centralSubsidyLakh, color: "#c7a14a" }] : []),
    ...(finance.stateOn ? [{ label: "State subsidy", value: finance.stateSubsidyLakh, color: "#e2c983" }] : []),
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <SiteBand
        site={site}
        eyebrow={mode === "pellet" ? "Pellets & briquettes" : "Compressed biogas"}
        title="Financial Modelling"
        facts={[`${site.radiusKm} km catchment`, design.route, `${fmt(design.outputTpd, 1)} ${design.outputUnit}`, `${district.state} policy: ${finance.govSupport || "not rated"}`]}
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
            label: finance.subsidyLakh > 0 ? "Net capex" : "Project capex",
            value: cr(capexShown),
            hint: finance.subsidyLakh > 0 ? `Gross ${cr(finance.capexLakh)} · subsidy ${cr(finance.subsidyLakh)}` : `Machines ${cr(finance.machineLakh)}`,
          },
          { label: "Annual EBITDA", value: cr(finance.ebitdaLakh), hint: `Revenue ${cr(finance.revenueLakh)}`, tone: finance.ebitdaLakh > 0 ? "good" : "warn" },
          {
            label: "Simple payback",
            value: finance.paybackYears ? `${fmt(finance.paybackYears, 1)} years` : "No surplus",
            hint: finance.subsidyLakh > 0 ? "On net capex after subsidy" : "On gross capex",
            tone: finance.paybackYears && finance.paybackYears <= 6 ? "good" : "warn",
          },
          {
            label: "Feedstock cost",
            value: `${cr(finance.feedstockLakh)}/yr`,
            hint: `Weighted ₹ ${fmt(finance.weightedPrice, 0)}/t · ${finance.pricePass ? "within" : "above"} the ₹ ${fmt(inventory.priceCutoff, 0)} cutoff`,
            tone: finance.pricePass ? "plain" : "warn",
          },
        ]}
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <Panel title="Cumulative cash" subtitle="Year 0 is the capex outlay; each year adds the same EBITDA. Interest, tax and depreciation are left out.">
            <PaybackChart capex={capexShown} annual={finance.ebitdaLakh} years={10} format={(v) => `₹${fmtCr(v, 0)} Cr`} />
          </Panel>
          <Panel title="Annual operating result" subtitle="Revenue steps up, costs step down, EBITDA is what is left.">
            <Waterfall steps={steps} format={(v) => `₹ ${fmtCr(v)} Cr`} />
          </Panel>
        </div>
        <div className="space-y-4">
          <Panel
            title="Subsidy"
            subtitle={
              isCbg
                ? "Turn each one on to deduct it from capex and payback."
                : "MNRE CFA and the Gujarat P&M subsidy. Off until turned on."
            }
          >
            <div className="space-y-2">
              <Switch
                label="Central subsidy"
                detail={`${isCbg ? "MoPNG" : "MNRE CFA"} · ${cr(finance.centralSubsidyLakh)}`}
                on={subsidy.central}
                onChange={(on) => setSubsidyToggle("central", on)}
              />
              <Switch
                label="State subsidy"
                detail={`${district.state} · ${cr(finance.stateSubsidyLakh)}`}
                on={subsidy.state}
                onChange={(on) => setSubsidyToggle("state", on)}
              />
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-muted">
              {isCbg ? (
                <>
                  Eligible CBG share {fmt(finance.eligibleShare * 100, 0)}%. Organic MSW is outside the central subsidy.
                  {finance.statePolicy ? ` ${finance.statePolicy.note}.` : " No capital-subsidy rate is listed for this state on the costing sheet."}
                  {finance.statePolicy?.durationYears
                    ? ` State capital subsidy is spread over ${finance.statePolicy.durationYears} years on the costing sheet; the full amount is deducted here.`
                    : ""}
                </>
              ) : (
                <>Central is ₹9 lakh per TPH of demonstrated capacity divided by 0.66, capped at ₹45 lakh. SGST refund and electricity-duty waiver stay outside this capex figure.</>
              )}
            </p>
          </Panel>
          <Panel title="Capital" subtitle={isCbg ? "Package capex, without GST" : "P&M including 18% GST, plus engineering at 5%"}>
            <StackedBars
              format={cr}
              rows={[
                { label: "Gross capex", total: finance.capexLakh, segments: capexSegments },
                ...(finance.subsidyLakh > 0 ? [{ label: "After subsidy", total: finance.capexLakh, segments: subsidySegments }] : []),
              ]}
            />
          </Panel>
        </div>
      </div>

      <Fold title="Capex lines and feedstock bill">
        <Card>
          <CardHeader
            title={isCbg ? "Plant capex" : "Plant and machinery"}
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
      </Fold>

      <p className="text-xs text-muted">
        {isCbg
          ? `State support rating: ${finance.govSupport || "not rated"}. High means a notified CBG policy with a capital or VGF incentive on the shortlist. Subsidy rupees are deducted only when the central or state toggle is on. SGST refund and electricity-duty waiver stay outside this capex figure.`
          : "Pellet and briquette EBITDA follows the Gujarat briquette workbook: feedstock, power, labour, repairs, dryer, rent, loaders, transport, overheads, and corporate allocation. Interest income on the workbook cash balance is left out. Subsidy rupees are deducted only when a toggle is on."}
      </p>
    </div>
  );
}
