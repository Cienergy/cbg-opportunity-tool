import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Button, Card, CardBody, CardHeader, PageIntro, Stat } from "../components/ui";
import { estimateEarthworks } from "../lib/earthworks";
import { defaultMix, designPlant } from "../lib/plantDesign";
import { useInventory } from "../lib/plantInventory";
import { usePlantCase } from "../lib/plantCase";
import { locationHref, siteKey } from "../lib/SiteContext";
import { useSiteCatchment } from "../lib/useSiteCatchment";
import { useData } from "../lib/DataContext";
import { fmt, fmtCr } from "../lib/utils";

export function EarthworksPage() {
  const { mode, loading, error, data } = useData();
  const { inventory } = useInventory();
  const { site, district, catchment, pool } = useSiteCatchment();
  const saved = usePlantCase();
  const key = siteKey(site);
  const product =
    mode === "pellet" ? (saved?.siteKey === key && saved.product === "briquette" ? "briquette" : "pellet") : "cbg";
  const savedHere = saved?.siteKey === key && saved.product === product;
  const targetOutputTpd = savedHere ? saved.targetOutputTpd : product === "cbg" ? 10 : 20;
  const mix = savedHere && saved?.mix.length ? saved.mix : defaultMix(pool, product);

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

  const estimate = design && design.feedTpd > 0 ? estimateEarthworks(design, inventory) : null;

  if (loading) return <div className="py-16 text-center text-muted">Loading…</div>;
  if (error || !data) return <div className="py-16 text-center text-pass">{error || "No data"}</div>;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageIntro
        eyebrow="Earthworks"
        title="Earthworks Estimation"
        body="Clearing, levelling, excavation, road formation, and surplus soil follow the selected location and the sized plant. Rates are edited in Inventory & Setting."
        action={
          <Link to="/inventory">
            <Button variant="secondary">Edit rates</Button>
          </Link>
        }
      />

      {!site || !district || !catchment || !design || !estimate ? (
        <Card>
          <CardBody>
            <p className="text-sm text-muted">Select a location first. Earthworks then uses that plant size and plot.</p>
            <Link to="/location" className="mt-3 inline-block">
              <Button variant="primary">Open Location</Button>
            </Link>
          </CardBody>
        </Card>
      ) : (
        <>
          <p className="text-sm text-navy">
            {site.label} · {district.district}, {district.state} · {fmt(design.outputTpd, 1)} {design.outputUnit} ·{" "}
            {fmt(design.land.acres, 2)} acres
            {" · "}
            <Link to={locationHref(site)} className="font-semibold text-leaf">
              Change location
            </Link>
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Plot" value={`${fmt(estimate.plotM2, 0)} m²`} hint={`${fmt(design.land.acres, 2)} acres`} />
            <Stat label="Excavation" value={`${fmt(estimate.excavationM3, 0)} m³`} hint="Tanks and foundations" />
            <Stat label="Earthworks" value={`₹ ${fmtCr(estimate.totalLakh)} Cr`} hint="Planning estimate, without GST" />
          </div>
          <Card>
            <CardHeader title="Quantity and cost" subtitle="These figures are a planning estimate from the plot and vessel sizes. They are not a contractor bill." />
            <CardBody className="overflow-x-auto p-0">
              <table className="w-full text-left text-sm">
                <thead className="text-[11px] uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-2">Item</th>
                    <th className="px-4 py-2">Quantity</th>
                    <th className="px-4 py-2">Rate</th>
                    <th className="px-4 py-2">INR Cr</th>
                    <th className="px-4 py-2">Basis</th>
                  </tr>
                </thead>
                <tbody>
                  {estimate.lines.map((line) => (
                    <tr key={line.item} className="border-t border-line/60">
                      <td className="px-4 py-2 font-medium text-navy">{line.item}</td>
                      <td className="tabular px-4 py-2">
                        {fmt(line.quantity, line.unit === "m³" ? 0 : 0)} {line.unit}
                      </td>
                      <td className="tabular px-4 py-2">
                        {fmt(line.rate, 0)} {line.rateUnit}
                      </td>
                      <td className="tabular px-4 py-2">{fmtCr(line.costLakh)}</td>
                      <td className="px-4 py-2 text-xs text-muted">{line.basis}</td>
                    </tr>
                  ))}
                  <tr className="border-t border-line/60 font-semibold text-navy">
                    <td className="px-4 py-2">Total earthworks</td>
                    <td className="px-4 py-2" />
                    <td className="px-4 py-2" />
                    <td className="tabular px-4 py-2">{fmtCr(estimate.totalLakh)}</td>
                    <td className="px-4 py-2 text-xs font-normal text-muted">Without GST</td>
                  </tr>
                </tbody>
              </table>
            </CardBody>
          </Card>
        </>
      )}
    </div>
  );
}
