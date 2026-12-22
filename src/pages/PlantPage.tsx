import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Button, Card, CardBody, CardHeader, Field, Input, PageIntro, Select, Stat } from "../components/ui";
import { useData } from "../lib/DataContext";
import { FEED_BY_ID, type FeedId } from "../lib/feedCatalog";
import { defaultMix, designPlant, type MixLine, type ProductKind } from "../lib/plantDesign";
import { useInventory } from "../lib/plantInventory";
import { savePlantCase, usePlantCase } from "../lib/plantCase";
import { locationHref, siteKey } from "../lib/SiteContext";
import { useSiteCatchment } from "../lib/useSiteCatchment";
import { fmt } from "../lib/utils";

export function PlantPage() {
  const { mode, loading, error, data } = useData();
  const { inventory } = useInventory();
  const { site, district, catchment, pool } = useSiteCatchment();
  const saved = usePlantCase();
  const modeRef = useRef(mode);
  const key = siteKey(site);
  const savedHere = saved?.siteKey === key;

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
    setTarget(mode === "pellet" ? "20" : "10");
    setMix(defaultMix(pool, product));
    // Reseed when the selected location changes. Mix edits stay until then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, product, pool.length, mode]);

  const targetNum = Number(target);
  const design = useMemo(() => {
    if (!mix.length) return null;
    return designPlant({
      product,
      mix,
      inv: inventory,
      targetOutputTpd: Number.isFinite(targetNum) && targetNum > 0 ? targetNum : null,
    });
  }, [mix, product, inventory, targetNum]);

  useEffect(() => {
    if (!site || !mix.length) return;
    savePlantCase({
      state: site.state,
      district: site.district,
      siteKey: key,
      product,
      mix,
      targetOutputTpd: Number.isFinite(targetNum) && targetNum > 0 ? targetNum : null,
    });
  }, [site, key, product, mix, targetNum]);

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
        body="Feedstock, machines, motors, and tanks follow the location selected on Location, District, or Scan."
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
              Select a location first. Technology Selection then reads that catchment and updates with it.
            </p>
            <Link to="/location" className="mt-3 inline-block">
              <Button variant="primary">Open Location</Button>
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

      {design && design.feedTpd > 0 && site && catchment && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Route" value={design.route} />
            <Stat label="Output" value={`${fmt(design.outputTpd, 1)} ${design.outputUnit}`} hint={`${fmt(design.annualOutputT, 0)} t/year`} />
            <Stat
              label="Feed intake"
              value={`${fmt(design.feedTpd, 1)} TPD`}
              hint={product === "cbg" ? "From shortlist CBG yield" : `${fmt(design.annualFeedT, 0)} t/year`}
            />
            <Stat label="Connected load" value={`${fmt(design.connectedKw, 0)} kW`} hint={`Running ${fmt(design.runningKw, 0)} kW`} />
          </div>

          {product === "cbg" && (
            <p className="text-sm text-muted">
              Catchment net CBG demand is {fmt(catchment.demandTpd, 1)} TPD.
              {catchment.pipelineKm != null ? ` Nearest pipeline ${fmt(catchment.pipelineKm, 1)} km.` : ""}
            </p>
          )}

          <Card>
            <CardHeader title="Tanks and stores" subtitle="Working dimensions from the mix and the inventory settings" />
            <CardBody className="overflow-x-auto p-0">
              <table className="w-full text-left text-sm">
                <thead className="text-[11px] uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-2">Vessel</th>
                    <th className="px-4 py-2">Count</th>
                    <th className="px-4 py-2">Volume m³</th>
                    <th className="px-4 py-2">Diameter m</th>
                    <th className="px-4 py-2">Height m</th>
                    <th className="px-4 py-2">Basis</th>
                  </tr>
                </thead>
                <tbody>
                  {design.tanks.map((t) => (
                    <tr key={t.name} className="border-t border-line/60">
                      <td className="px-4 py-2 font-medium text-navy">{t.name}</td>
                      <td className="tabular px-4 py-2">{t.count}</td>
                      <td className="tabular px-4 py-2">{fmt(t.volumeM3, 0)}</td>
                      <td className="tabular px-4 py-2">{fmt(t.diameterM, 1)}</td>
                      <td className="tabular px-4 py-2">{fmt(t.heightM, 1)}</td>
                      <td className="px-4 py-2 text-xs text-muted">{t.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Machines and motors" subtitle="Count is sized to the line duty. Edit ratings on Inventory & Setting." />
            <CardBody className="overflow-x-auto p-0">
              <table className="w-full text-left text-sm">
                <thead className="text-[11px] uppercase tracking-wide text-muted">
                  <tr>
                    <th className="px-4 py-2">Machine</th>
                    <th className="px-4 py-2">Count</th>
                    <th className="px-4 py-2">Duty</th>
                    <th className="px-4 py-2">Motor kW each</th>
                    <th className="px-4 py-2">Motor kW total</th>
                  </tr>
                </thead>
                <tbody>
                  {design.machines.map((m) => (
                    <tr key={m.id} className="border-t border-line/60">
                      <td className="px-4 py-2 font-medium text-navy">{m.name}</td>
                      <td className="tabular px-4 py-2">{m.count}</td>
                      <td className="px-4 py-2 text-xs text-muted">{m.duty}</td>
                      <td className="tabular px-4 py-2">{fmt(m.motorKwEach, 1)}</td>
                      <td className="tabular px-4 py-2">{fmt(m.motorKwTotal, 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardBody>
          </Card>

          <ul className="list-disc space-y-1 pl-5 text-xs text-muted">
            {design.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
