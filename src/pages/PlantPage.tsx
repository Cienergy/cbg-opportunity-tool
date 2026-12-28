import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { BarList, KpiTiles, NoSiteState, Panel, SiteBand, type Tile } from "../components/Dashboard";
import { Button, Card, CardBody, CardHeader, Fold, Input, Select, Stat } from "../components/ui";
import { useData } from "../lib/DataContext";
import { FEED_BY_ID, type FeedId } from "../lib/feedCatalog";
import { CBG_FEED } from "../lib/plantCosting";
import { SBF_FEED } from "../lib/pelletCosting";
import { defaultMix, designPlant, type MixLine, type PlantDesign, type ProductKind } from "../lib/plantDesign";
import { financePlant, type FinanceResult } from "../lib/plantFinance";
import { plantYieldTPerT, useInventory } from "../lib/plantInventory";
import { savePlantCase, syncMixToPool, usePlantCase } from "../lib/plantCase";
import { siteKey } from "../lib/SiteContext";
import { useSiteCatchment } from "../lib/useSiteCatchment";
import { cn, fmt, fmtCr } from "../lib/utils";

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

  if (!site || !district || !catchment) return <NoSiteState page="Technology Selection" />;

  const ready = design && finance && design.feedTpd > 0 ? { design, finance } : null;
  const feedRows = pool.filter((row) => (product === "cbg" ? FEED_BY_ID[row.id].cbg : FEED_BY_ID[row.id].pellet));
  const usedTotal = mix.reduce((sum, m) => sum + m.useKtpa, 0);
  const capexRows = ready
    ? ready.design.capexLines.length
      ? ready.design.capexLines.map((line) => ({ label: line.section, value: line.costLakh, hint: line.quantity }))
      : [
          ...[...new Set(ready.design.machines.map((m) => m.section))].map((section) => ({
            label: section,
            value: ready.design.machines.filter((m) => m.section === section).reduce((sum, m) => sum + m.costLakh, 0),
          })),
          { label: "Civil and installation", value: ready.finance.civilLakh },
        ]
    : [];

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <SiteBand
        site={site}
        eyebrow={mode === "pellet" ? "Pellets & briquettes" : "Compressed biogas"}
        title="Plant Technology"
        facts={[
          `${site.radiusKm} km · ${catchment.talukas.length} talukas`,
          ready ? ready.design.route : null,
          product === "cbg" ? `Catchment demand ${fmt(catchment.demandTpd, 1)} TPD` : null,
          product === "cbg" && catchment.pipelineKm != null ? `Pipeline ${fmt(catchment.pipelineKm, 0)} km` : null,
        ]}
        actions={
          <Link to="/finance">
            <Button variant="secondary" className="rounded-full">
              Open finance
            </Button>
          </Link>
        }
      >
        <div className="flex flex-wrap items-end gap-3 border-t border-line/70 pt-3">
          {mode === "pellet" ? (
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Product</span>
              <Select value={product} onChange={(e) => setProduct(e.target.value as ProductKind)} className="w-40">
                <option value="pellet">Pellets</option>
                <option value="briquette">Briquettes</option>
              </Select>
            </label>
          ) : null}
          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
              Output cap, {product === "cbg" ? "TPD CBG" : "TPD"}
            </span>
            <Input
              type="number"
              min={0}
              step="0.1"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder="Feed-limited"
              className="w-36"
            />
          </label>
          <p className="max-w-sm pb-1 text-[11px] text-muted">
            Default is 10 TPD CBG or 20 TPD pellets. Clear the cap to size on the whole mix.
          </p>
        </div>
      </SiteBand>

      {ready ? (
        <KpiTiles
          items={[
            { label: "Output", value: `${fmt(ready.design.outputTpd, 1)} ${ready.design.outputUnit}`, hint: `${fmt(ready.design.annualOutputT, 0)} t/year` },
            { label: "Feed intake", value: `${fmt(ready.design.feedTpd, 1)} TPD`, hint: `${fmt(ready.design.annualFeedT, 0)} t/year` },
            mainLineTile(ready.design),
            { label: "Connected load", value: `${fmt(ready.design.connectedKw, 0)} kW`, hint: `Running ${fmt(ready.design.runningKw, 0)} kW` },
            { label: "Land", value: `${fmt(ready.design.land.acres, 2)} acres`, hint: `${fmt(ready.design.land.totalM2, 0)} m²` },
            { label: "Full capex", value: `₹ ${fmtCr(ready.finance.capexLakh)} Cr`, hint: product === "cbg" ? "Packages, without GST" : "P&M with GST", tone: "good" },
          ]}
        />
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Panel
          title="Feedstock combination"
          subtitle="Available is the surplus inside the catchment radius. Set how much of each feed the plant takes."
          action={
            <Button variant="secondary" className="shrink-0 rounded-full" onClick={() => setMix(defaultMix(pool, product))}>
              Use available mix
            </Button>
          }
        >
          <div className="hidden grid-cols-[minmax(0,1fr)_72px_104px_minmax(80px,140px)] gap-3 border-b border-line/70 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted sm:grid">
            <span>Feed</span>
            <span className="text-right">Available</span>
            <span>Use, KTPA</span>
            <span>Share</span>
          </div>
          <ul>
            {feedRows.map((row) => {
              const use = mix.find((m) => m.id === row.id)?.useKtpa ?? 0;
              const share = usedTotal > 0 ? use / usedTotal : 0;
              const over = use > row.availableKtpa + 0.001;
              return (
                <li
                  key={row.id}
                  className={cn(
                    "grid grid-cols-[minmax(0,1fr)_104px] items-center gap-x-3 gap-y-1 border-b border-dashed border-line/70 py-2 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_72px_104px_minmax(80px,140px)]",
                    use <= 0 && row.availableKtpa <= 0 && "opacity-60"
                  )}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-medium text-navy">{row.label}</span>
                    <span className="block truncate text-[11px] text-muted">{row.source}</span>
                  </span>
                  <span className="hidden text-right text-[12.5px] tabular text-navy sm:block">{fmt(row.availableKtpa, 1)}</span>
                  <label className="block">
                    <span className="sr-only">{row.label} use, KTPA</span>
                    <Input
                      type="number"
                      min={0}
                      step="0.1"
                      value={Number(use.toFixed(2))}
                      onChange={(e) => setUse(row.id, Number(e.target.value))}
                      className={cn("h-9", over && "border-watch")}
                    />
                  </label>
                  <span className="col-span-2 flex items-center gap-2 sm:col-span-1">
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-mist">
                      <span className="block h-full rounded-full bg-leaf" style={{ width: `${share * 100}%` }} />
                    </span>
                    <span className="w-9 text-right text-[11.5px] tabular text-navy">{usedTotal > 0 ? `${fmt(share * 100, 0)}%` : "—"}</span>
                  </span>
                  {over ? (
                    <span className="col-span-2 text-[11px] text-watch sm:col-span-4">
                      Above the {fmt(row.availableKtpa, 1)} KTPA available in the catchment.
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </Panel>

        {ready ? (
          <Panel title="Where the capex goes" subtitle={`₹ ${fmtCr(ready.finance.capexLakh)} Cr across ${capexRows.length} lines`}>
            <BarList rows={capexRows} format={(v) => `₹ ${fmtCr(v)} Cr`} limit={8} />
          </Panel>
        ) : (
          <Panel title="Where the capex goes">
            <p className="text-sm text-muted">Set some feed above to size the plant.</p>
          </Panel>
        )}
      </div>

      {design && finance && design.feedTpd > 0 ? (
        <>
          <Fold title="Summary table">
            <div className="-mx-4 overflow-x-auto">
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
            </div>
          </Fold>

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
      ) : null}
    </div>
  );
}

function mainLineTile(design: PlantDesign): Tile {
  if (design.product === "cbg") {
    const digester = design.tanks.find((tank) => tank.name === "Digester");
    return { label: "Digesters", value: String(digester?.count ?? 0), hint: digester ? `${fmt(digester.volumeM3, 0)} m³ each` : undefined };
  }
  const line = design.machines.find((machine) => machine.id === (design.product === "pellet" ? "sbf-pellet" : "sbf-briq"));
  return {
    label: design.product === "pellet" ? "Pellet mills" : "Briquette presses",
    value: String(line?.count ?? 0),
    hint: line?.duty,
  };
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
