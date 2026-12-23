import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Button, Card, CardBody, CardHeader, Field, Input, PageIntro, Select, Stat } from "../components/ui";
import { useData } from "../lib/DataContext";
import { FEED_BY_ID, type FeedId } from "../lib/feedCatalog";
import { CBG_FEED } from "../lib/plantCosting";
import { SBF_FEED } from "../lib/pelletCosting";
import { defaultMix, designPlant, type MixLine, type PlantDesign, type ProductKind } from "../lib/plantDesign";
import { financePlant, type FinanceResult } from "../lib/plantFinance";
import { plantYieldTPerT, useInventory } from "../lib/plantInventory";
import { savePlantCase, syncMixToPool, usePlantCase } from "../lib/plantCase";
import { locationHref, siteKey } from "../lib/SiteContext";
import { useSiteCatchment } from "../lib/useSiteCatchment";
import { fmt, fmtCr } from "../lib/utils";

export function PlantPage() {
  const { mode, loading, error, data } = useData();
  const { inventory } = useInventory();
  const { site, district, catchment, pool } = useSiteCatchment();
  const saved = usePlantCase();
  const modeRef = useRef(mode);
  const poolRef = useRef(pool);
  const seedRef = useRef("");
  const key = siteKey(site);
  const savedHere =
    saved?.siteKey === key && (mode === "pellet" ? saved.product !== "cbg" : saved.product === "cbg");
  const poolSig = pool.map((row) => `${row.id}:${row.availableKtpa.toFixed(3)}`).join("|");

  const [product, setProduct] = useState<ProductKind>(
    mode === "pellet" ? (savedHere && saved?.product === "briquette" ? "briquette" : "pellet") : "cbg"
  );
  const [mix, setMix] = useState<MixLine[]>(savedHere ? saved?.mix ?? [] : []);
  const [target, setTarget] = useState(
    savedHere && saved?.targetOutputTpd ? String(saved.targetOutputTpd) : mode === "pellet" ? "20" : "10"
  );

  useEffect(() => {
    if (modeRef.current === mode) return;
    modeRef.current = mode;
    setProduct(mode === "pellet" ? "pellet" : "cbg");
    setTarget(mode === "pellet" ? "20" : "10");
    setMix([]);
  }, [mode]);

  useEffect(() => {
    if (!key || !pool.length) return;
    const seed = `${key}|${mode}|${pool.length}`;
    if (seedRef.current === seed) return;
    seedRef.current = seed;
    const keep =
      saved?.siteKey === key &&
      saved.mix.length > 0 &&
      (mode === "pellet" ? saved.product !== "cbg" : saved.product === "cbg");
    if (keep && saved) {
      setMix(saved.mix);
      setProduct(mode === "pellet" ? (saved.product === "briquette" ? "briquette" : "pellet") : "cbg");
      if (saved.targetOutputTpd) setTarget(String(saved.targetOutputTpd));
      return;
    }
    const nextProduct = mode === "pellet" ? "pellet" : "cbg";
    setProduct(nextProduct);
    setTarget(mode === "pellet" ? "20" : "10");
    setMix(defaultMix(pool, nextProduct));
    poolRef.current = pool;
    // Reseed when the selected location or business mode changes. A pellet/briquette
    // switch stays on the product the user picked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, pool.length, mode]);

  useEffect(() => {
    const previous = poolRef.current;
    poolRef.current = pool;
    if (!pool.length) return;
    setMix((prev) => {
      if (!prev.length) return prev;
      const previousAvail = Object.fromEntries(previous.map((row) => [row.id, row.availableKtpa]));
      return syncMixToPool(prev, pool, product, { ...previousAvail, ...saved?.poolAvail });
    });
  }, [pool, poolSig, product, saved?.poolAvail]);

  const targetNum = Number(target);
  const design = useMemo(() => {
    if (!mix.length) return null;
    return designPlant({
      product,
      mix,
      inv: inventory,
      targetOutputTpd: Number.isFinite(targetNum) && targetNum > 0 ? targetNum : null,
      stateCode: district?.stateCode,
    });
  }, [mix, product, inventory, targetNum, district?.stateCode]);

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

  useEffect(() => {
    if (!site || !mix.length) return;
    if (seedRef.current !== `${key}|${mode}|${pool.length}`) return;
    savePlantCase({
      state: site.state,
      district: site.district,
      siteKey: key,
      product,
      mix,
      targetOutputTpd: Number.isFinite(targetNum) && targetNum > 0 ? targetNum : null,
      poolAvail: Object.fromEntries(pool.map((row) => [row.id, row.availableKtpa])),
    });
  }, [site, key, product, mix, targetNum, pool, mode]);

  if (loading) return <div className="py-16 text-center text-muted">Loading…</div>;
  if (error || !data) return <div className="py-16 text-center text-pass">{error || "No data"}</div>;

  const setUse = (id: FeedId, value: number) => {
    setMix((prev) => {
      const others = prev.filter((m) => m.id !== id);
      return [...others, { id, useKtpa: Math.max(0, value) }];
    });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageIntro
        eyebrow={mode === "pellet" ? "Pellets & briquettes" : "Compressed biogas"}
        title="Technology Selection"
        body="Choose the feed mix for the selected location. Open the detail section for tanks, machines, and land."
        action={
          <Link to="/finance">
            <Button variant="secondary">Open finance</Button>
          </Link>
        }
      />

      {!site || !district || !catchment ? (
        <Card>
          <CardBody>
            <p className="text-sm text-muted">
              Pin a location first. Technology Selection then reads that catchment and updates with it.
            </p>
            <Link to="/suitability/feedstock" className="mt-3 inline-block">
              <Button variant="primary">Open Location Suitability</Button>
            </Link>
          </CardBody>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader
              title="Selected location"
              subtitle="Changing the Location PIN, radius, or district refreshes this page"
              action={
                <Link to={locationHref(site)}>
                  <Button variant="secondary">Change location</Button>
                </Link>
              }
            />
            <CardBody className="grid gap-3 md:grid-cols-4">
              <Field label="Location">
                <Input value={`${site.label} · ${site.district}, ${site.state}`} readOnly />
              </Field>
              <Field label="Catchment">
                <Input value={`${site.radiusKm} km · ${catchment.talukas.length} talukas`} readOnly />
              </Field>
              {mode === "pellet" ? (
                <Field label="Product">
                  <Select value={product} onChange={(e) => setProduct(e.target.value as ProductKind)}>
                    <option value="pellet">Pellets</option>
                    <option value="briquette">Briquettes</option>
                  </Select>
                </Field>
              ) : (
                <Field label="Product">
                  <Input value="CBG" readOnly />
                </Field>
              )}
              <Field label="Output cap (TPD, optional)">
                <Input type="number" min={0} step="0.1" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="Feed-limited" />
                <p className="mt-1 text-[11px] text-muted">Default size is 10 TPD CBG or 20 TPD pellets. Clear the cap to use the full mix.</p>
              </Field>
            </CardBody>
          </Card>

          {design && finance && design.feedTpd > 0 && catchment && (
            <Card>
              <CardHeader
                title="1. Summary"
                subtitle="Counts and full capex for this location. Open the detail section for the breakup."
              />
              <CardBody className="overflow-x-auto p-0">
                <table className="w-full text-left text-sm">
                  <thead className="text-[11px] uppercase tracking-wide text-muted">
                    <tr>
                      <th className="px-4 py-2">Item</th>
                      <th className="px-4 py-2">Count</th>
                      <th className="px-4 py-2">Quantity</th>
                      <th className="px-4 py-2">Amount, INR Cr</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summaryRows(design, finance, inventory.civilPct).map((row) => (
                      <tr key={`${row.item}-${row.quantity}`} className={`border-t border-line/60 ${row.strong ? "font-semibold text-navy" : ""}`}>
                        <td className="px-4 py-2 font-medium text-navy">{row.item}</td>
                        <td className="tabular px-4 py-2">{row.count}</td>
                        <td className="tabular px-4 py-2">{row.quantity}</td>
                        <td className="tabular px-4 py-2">{row.amount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader
              title="Feedstock combination"
              subtitle="Available quantity is the surplus inside the selected location radius."
              action={
                <Button variant="secondary" onClick={() => setMix(defaultMix(pool, product))}>
                  Use available mix
                </Button>
              }
            />
            <CardBody className="overflow-x-auto p-0">
              <table className="w-full text-left text-sm">
                <thead className="text-[11px] uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-2">Feed</th>
                    <th className="px-4 py-2">Available KTPA</th>
                    <th className="px-4 py-2">Use KTPA</th>
                    <th className="px-4 py-2">Share</th>
                    <th className="px-4 py-2">Source</th>
                  </tr>
                </thead>
                <tbody>
                  {pool
                    .filter((row) => (product === "cbg" ? FEED_BY_ID[row.id].cbg : FEED_BY_ID[row.id].pellet))
                    .map((row) => {
                      const use = mix.find((m) => m.id === row.id)?.useKtpa ?? 0;
                      const usedTotal = mix.reduce((s, m) => s + m.useKtpa, 0);
                      return (
                        <tr key={row.id} className="border-t border-line/60">
                          <td className="px-4 py-2 font-medium text-navy">{row.label}</td>
                          <td className="tabular px-4 py-2">{fmt(row.availableKtpa, 1)}</td>
                          <td className="px-4 py-2">
                            <Input
                              type="number"
                              min={0}
                              step="0.1"
                              value={Number(use.toFixed(2))}
                              onChange={(e) => setUse(row.id, Number(e.target.value))}
                            />
                          </td>
                          <td className="tabular px-4 py-2">{usedTotal > 0 ? `${fmt((use / usedTotal) * 100, 0)}%` : "—"}</td>
                          <td className="px-4 py-2 text-xs text-muted">{row.source}</td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </CardBody>
          </Card>
        </>
      )}

      {design && finance && design.feedTpd > 0 && site && catchment && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Stat label="Route" value={design.route} />
            <Stat label="Output" value={`${fmt(design.outputTpd, 1)} ${design.outputUnit}`} hint={`${fmt(design.annualOutputT, 0)} t/year`} />
            <Stat
              label="Feed intake"
              value={`${fmt(design.feedTpd, 1)} TPD`}
              hint={`${fmt(design.annualFeedT, 0)} t/year`}
            />
            <Stat label="Connected load" value={`${fmt(design.connectedKw, 0)} kW`} hint={`Running ${fmt(design.runningKw, 0)} kW`} />
            <Stat label="Land" value={`${fmt(design.land.acres, 2)} acres`} hint={`${fmt(design.land.hectares, 2)} ha · ${fmt(design.land.totalM2, 0)} m²`} />
          </div>

          {product === "cbg" && (
            <p className="text-sm text-muted">
              Catchment net CBG demand is {fmt(catchment.demandTpd, 1)} TPD.
              {catchment.pipelineKm != null ? ` Nearest pipeline ${fmt(catchment.pipelineKm, 1)} km.` : ""}
            </p>
          )}

          <details className="rounded-2xl border border-line/70 bg-card/90">
            <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-navy">
              Process, tanks, machines, land, and electrical detail
            </summary>
            <div className="space-y-4 px-4 pb-4">
          <Card>
            <CardHeader title="2. Feedstock balance" subtitle="Use is the selected mix. Intake below is after the output cap." />
            <CardBody className="overflow-x-auto p-0">
              <table className="w-full text-left text-sm">
                <thead className="text-[11px] uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-2">Feed</th>
                    <th className="px-4 py-2">Use KTPA</th>
                    <th className="px-4 py-2">Intake TPD</th>
                    <th className="px-4 py-2">Share</th>
                    <th className="px-4 py-2">{product === "cbg" ? "CBG Nm³/day" : "Product t/year"}</th>
                    <th className="px-4 py-2">Solids / moisture</th>
                  </tr>
                </thead>
                <tbody>
                  {design.mix.map((line) => {
                    const def = FEED_BY_ID[line.id];
                    const spec = CBG_FEED[line.id];
                    const sbf = SBF_FEED[line.id];
                    const contribution =
                      product === "cbg"
                        ? (line.tpd * plantYieldTPerT(inventory, line.id) * 1000) / Math.max(inventory.cbgDensity, 0.01)
                        : design.annualOutputT * line.share;
                    return (
                      <tr key={line.id} className="border-t border-line/60">
                        <td className="px-4 py-2 font-medium text-navy">{line.label}</td>
                        <td className="tabular px-4 py-2">{fmt(line.useKtpa, 2)}</td>
                        <td className="tabular px-4 py-2">{fmt(line.tpd, 2)}</td>
                        <td className="tabular px-4 py-2">{fmt(line.share * 100, 0)}%</td>
                        <td className="tabular px-4 py-2">{fmt(contribution, 0)}</td>
                        <td className="px-4 py-2 text-xs text-muted">
                          {product === "cbg" && spec
                            ? `${fmt((1 - spec.moisture) * 100, 0)}% TS · ${fmt(spec.moisture * 100, 0)}% moisture`
                            : `${fmt((1 - (sbf?.moisture ?? def.moisture)) * 100, 0)}% TS · ${fmt((sbf?.moisture ?? def.moisture) * 100, 0)}% moisture`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="3. Process balance" subtitle="Each line shows the quantity and the inventory rule that produced it." />
            <CardBody className="overflow-x-auto p-0">
              <table className="w-full text-left text-sm">
                <thead className="text-[11px] uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-2">Item</th>
                    <th className="px-4 py-2">Value</th>
                    <th className="px-4 py-2">Basis</th>
                  </tr>
                </thead>
                <tbody>
                  {design.balance.map((row) => (
                    <tr key={row.label} className="border-t border-line/60">
                      <td className="px-4 py-2 font-medium text-navy">{row.label}</td>
                      <td className="tabular px-4 py-2">{row.value}</td>
                      <td className="px-4 py-2 text-xs text-muted">{row.basis}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="4. Tanks and stores" subtitle="Working volume, dimensions, and the land each vessel occupies" />
            <CardBody className="overflow-x-auto p-0">
              <table className="w-full text-left text-sm">
                <thead className="text-[11px] uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-2">Section</th>
                    <th className="px-4 py-2">Vessel</th>
                    <th className="px-4 py-2">Count</th>
                    <th className="px-4 py-2">Volume m³</th>
                    <th className="px-4 py-2">Diameter m</th>
                    <th className="px-4 py-2">Height m</th>
                    <th className="px-4 py-2">Footprint m²</th>
                    <th className="px-4 py-2">Basis</th>
                  </tr>
                </thead>
                <tbody>
                  {design.tanks.map((t) => (
                    <tr key={t.name} className="border-t border-line/60">
                      <td className="px-4 py-2 text-xs text-muted">{t.section}</td>
                      <td className="px-4 py-2 font-medium text-navy">{t.name}</td>
                      <td className="tabular px-4 py-2">{t.count}</td>
                      <td className="tabular px-4 py-2">{fmt(t.volumeM3, 0)}</td>
                      <td className="tabular px-4 py-2">{fmt(t.diameterM, 1)}</td>
                      <td className="tabular px-4 py-2">{fmt(t.heightM, 1)}</td>
                      <td className="tabular px-4 py-2">{fmt(t.footprintM2, 0)}</td>
                      <td className="px-4 py-2 text-xs text-muted">{t.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardBody>
          </Card>

          {[...new Set(design.machines.map((m) => m.section))].map((section) => (
            <Card key={section}>
              <CardHeader title={`5. ${section}`} subtitle="Count follows the duty and the rated capacity saved in Inventory & Setting." />
              <CardBody className="overflow-x-auto p-0">
                <table className="w-full text-left text-sm">
                  <thead className="text-[11px] uppercase tracking-wide text-muted">
                    <tr>
                      <th className="px-4 py-2">Machine</th>
                      <th className="px-4 py-2">Count</th>
                      <th className="px-4 py-2">Rated capacity</th>
                      <th className="px-4 py-2">Duty</th>
                      <th className="px-4 py-2">Motor kW each</th>
                      <th className="px-4 py-2">Motor kW total</th>
                      <th className="px-4 py-2">Cost, INR Cr</th>
                    </tr>
                  </thead>
                  <tbody>
                    {design.machines
                      .filter((m) => m.section === section)
                      .map((m) => (
                        <tr key={m.id} className="border-t border-line/60">
                          <td className="px-4 py-2">
                            <div className="font-medium text-navy">{m.name}</div>
                            {m.note ? <div className="text-[11px] text-muted">{m.note}</div> : null}
                          </td>
                          <td className="tabular px-4 py-2">{m.count}</td>
                          <td className="tabular px-4 py-2">
                            {m.unit === "m3" && m.ratedCapacity <= 1 ? m.duty : `${fmt(m.ratedCapacity, 1)} ${m.unit}`}
                          </td>
                          <td className="px-4 py-2 text-xs text-muted">{m.duty}</td>
                          <td className="tabular px-4 py-2">{fmt(m.motorKwEach, 1)}</td>
                          <td className="tabular px-4 py-2">{fmt(m.motorKwTotal, 1)}</td>
                          <td className="tabular px-4 py-2">{fmtCr(m.costLakh)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </CardBody>
            </Card>
          ))}

          <Card>
            <CardHeader
              title="6. Land breakup"
              subtitle={`${fmt(design.land.totalM2, 0)} m² · ${fmt(design.land.acres, 2)} acres · ${fmt(design.land.hectares, 2)} ha`}
            />
            <CardBody className="overflow-x-auto p-0">
              <table className="w-full text-left text-sm">
                <thead className="text-[11px] uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-2">Section</th>
                    <th className="px-4 py-2">Area m²</th>
                    <th className="px-4 py-2">Acres</th>
                    <th className="px-4 py-2">Basis</th>
                  </tr>
                </thead>
                <tbody>
                  {design.land.lines.map((line) => (
                    <tr key={line.section} className="border-t border-line/60">
                      <td className="px-4 py-2 font-medium text-navy">{line.section}</td>
                      <td className="tabular px-4 py-2">{fmt(line.areaM2, 0)}</td>
                      <td className="tabular px-4 py-2">{fmt(line.areaM2 / 4046.86, 2)}</td>
                      <td className="px-4 py-2 text-xs text-muted">{line.basis}</td>
                    </tr>
                  ))}
                  <tr className="border-t border-line/60 font-semibold text-navy">
                    <td className="px-4 py-2">Total plot</td>
                    <td className="tabular px-4 py-2">{fmt(design.land.totalM2, 0)}</td>
                    <td className="tabular px-4 py-2">{fmt(design.land.acres, 2)}</td>
                    <td className="px-4 py-2 text-xs font-normal text-muted">
                      Built {fmt(design.land.builtM2, 0)} m² · roads {fmt(design.land.roadM2, 0)} m² · green belt {fmt(design.land.greenM2, 0)} m²
                    </td>
                  </tr>
                </tbody>
              </table>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="7. Electrical load"
              subtitle={design.product === "cbg" ? "Connected load and daily energy follow plant output." : "Connected load follows the equipment list. Daily energy excludes the dryer, which is costed separately."}
            />
            <CardBody className="grid gap-3 sm:grid-cols-3">
              <Stat label="Connected load" value={`${fmt(design.connectedKw, 0)} kW`} />
              <Stat label="Running load" value={`${fmt(design.runningKw, 0)} kW`} hint={`Load factor ${fmt(inventory.loadFactor * 100, 0)}%`} />
              <Stat
                label="Daily energy"
                value={`${fmt(design.dailyKwh || design.runningKw * design.hoursPerDay, 0)} kWh`}
                hint={`${design.hoursPerDay} h/day · ${design.operatingDays} days`}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="8. Calculation notes" />
            <CardBody>
              <ul className="list-disc space-y-1 pl-5 text-xs text-muted">
                {design.notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
                {design.product !== "cbg" ? (
                  <li>Plot area is the 65,000 sq ft four-line case, scaled by the installed line count. Land is rented.</li>
                ) : null}
              </ul>
            </CardBody>
          </Card>
            </div>
          </details>
        </>
      )}
    </div>
  );
}

function summaryRows(design: PlantDesign, finance: FinanceResult, civilPct: number) {
  const machineCount = design.machines.reduce((sum, machine) => sum + machine.count, 0);
  const digester = design.tanks.find((tank) => tank.name === "Digester");
  const mainLine =
    design.product === "cbg"
      ? digester
      : design.machines.find((machine) => machine.id === (design.product === "pellet" ? "sbf-pellet" : "sbf-briq"));
  const mainCount = design.product === "cbg" ? digester?.count ?? 0 : mainLine && "count" in mainLine ? mainLine.count : 0;
  const mainQty =
    design.product === "cbg" && digester
      ? `${fmt(digester.volumeM3, 0)} m³ each`
      : mainLine && "duty" in mainLine
        ? mainLine.duty
        : "—";
  return [
    { item: "Output", count: "—", quantity: `${fmt(design.outputTpd, 1)} ${design.outputUnit}`, amount: "—", strong: false },
    { item: "Feed intake", count: "—", quantity: `${fmt(design.feedTpd, 1)} TPD`, amount: "—", strong: false },
    {
      item: design.product === "cbg" ? "Digesters" : design.product === "pellet" ? "Pellet mills" : "Briquette presses",
      count: String(mainCount),
      quantity: mainQty,
      amount: "—",
      strong: false,
    },
    { item: "Installed machines", count: String(machineCount), quantity: `${fmt(design.connectedKw, 0)} kW connected`, amount: "—", strong: false },
    { item: "Land", count: "—", quantity: `${fmt(design.land.acres, 2)} acres · ${fmt(design.land.totalM2, 0)} m²`, amount: "—", strong: false },
    ...(design.capexLines.length
      ? design.capexLines.map((line) => ({
          item: line.section,
          count: line.count,
          quantity: line.quantity,
          amount: fmtCr(line.costLakh),
          strong: false,
        }))
      : [
          { item: "Machines and tanks", count: String(machineCount), quantity: "Sum of the machine sections", amount: fmtCr(finance.machineLakh), strong: false },
          {
            item: "Civil and installation",
            count: "—",
            quantity: `${fmt(civilPct * 100, 0)}% of machines and tanks`,
            amount: fmtCr(finance.civilLakh),
            strong: false,
          },
        ]),
    { item: "Full CAPEX", count: "—", quantity: design.product === "cbg" ? "Plant packages, without GST" : "P&M including GST, plus engineering", amount: fmtCr(finance.capexLakh), strong: true },
  ];
}
