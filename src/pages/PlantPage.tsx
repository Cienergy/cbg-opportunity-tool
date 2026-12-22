import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Button, Card, CardBody, CardHeader, Field, Input, PageIntro, Select, Stat } from "../components/ui";
import { useData } from "../lib/DataContext";
import { districtFeedPool } from "../lib/districtFeed";
import { FEED_BY_ID, type FeedId } from "../lib/feedCatalog";
import { defaultMix, designPlant, type MixLine, type ProductKind } from "../lib/plantDesign";
import { useInventory } from "../lib/plantInventory";
import { loadPlantCase, savePlantCase } from "../lib/plantCase";
import { findDistrictInState } from "../lib/types";
import { fmt } from "../lib/utils";

export function PlantPage() {
  const { data, mode, loading, error } = useData();
  const { inventory } = useInventory();
  const [params, setParams] = useSearchParams();
  const saved = loadPlantCase();
  const modeRef = useRef(mode);

  const states = useMemo(
    () => [...new Set((data?.districts ?? []).map((d) => d.state).filter(Boolean) as string[])].sort(),
    [data]
  );

  const [state, setState] = useState(params.get("state") || saved?.state || "");
  const [districtName, setDistrictName] = useState(params.get("district") || saved?.district || "");
  const [product, setProduct] = useState<ProductKind>(
    mode === "pellet" ? (saved?.product === "briquette" ? "briquette" : "pellet") : "cbg"
  );
  const [mix, setMix] = useState<MixLine[]>(saved?.mix ?? []);
  const [target, setTarget] = useState(saved?.targetOutputTpd ? String(saved.targetOutputTpd) : mode === "pellet" ? "20" : "10");

  useEffect(() => {
    if (modeRef.current === mode) return;
    modeRef.current = mode;
    setProduct(mode === "pellet" ? "pellet" : "cbg");
    setTarget(mode === "pellet" ? "20" : "10");
    setMix([]);
  }, [mode]);

  const districts = useMemo(
    () =>
      (data?.districts ?? [])
        .filter((d) => d.state === state)
        .map((d) => d.district)
        .filter(Boolean)
        .sort() as string[],
    [data, state]
  );

  const district = data && state && districtName ? findDistrictInState(data.districts, state, districtName) : null;
  const pool = useMemo(
    () => (data && district ? districtFeedPool(data, district, inventory) : []),
    [data, district, inventory]
  );

  useEffect(() => {
    if (!pool.length) return;
    setMix((prev) => {
      const sameDistrict = saved?.state === state && saved?.district === districtName && prev.length > 0;
      if (sameDistrict) return prev;
      return defaultMix(pool, product);
    });
    // Seed the mix when the district or product family changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, districtName, product, pool.length]);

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
    if (!state || !districtName) return;
    savePlantCase({
      state,
      district: districtName,
      product,
      mix,
      targetOutputTpd: Number.isFinite(targetNum) && targetNum > 0 ? targetNum : null,
    });
    const next = new URLSearchParams(params);
    next.set("state", state);
    next.set("district", districtName);
    setParams(next, { replace: true });
  }, [state, districtName, product, mix, targetNum, params, setParams]);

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
        title="Plant"
        body="Choose a district, set the feedstock combination, and size the machines, motors, and tanks from Inventory & Setting."
        action={
          <Link to={`/finance?state=${encodeURIComponent(state)}&district=${encodeURIComponent(districtName)}`}>
            <Button variant="secondary">Open finance</Button>
          </Link>
        }
      />

      <Card>
        <CardHeader title="Site and product" subtitle="Feed pool is the district surplus already used on Location and District" />
        <CardBody className="grid gap-3 md:grid-cols-4">
          <Field label="State">
            <Select
              value={state}
              onChange={(e) => {
                setState(e.target.value);
                setDistrictName("");
                setMix([]);
              }}
            >
              <option value="">Select state</option>
              {states.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="District">
            <Select
              value={districtName}
              onChange={(e) => {
                setDistrictName(e.target.value);
                setMix([]);
              }}
            >
              <option value="">Select district</option>
              {districts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </Select>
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

      {district && (
        <Card>
          <CardHeader
            title="Feedstock combination"
            subtitle="Use can be lowered. Available quantity is the district pool."
            action={
              <Button
                variant="secondary"
                onClick={() => setMix(defaultMix(pool, product))}
              >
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
      )}

      {design && design.feedTpd > 0 && (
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

          {product === "cbg" && district && (
            <p className="text-sm text-muted">
              District net CBG demand is {fmt(district.netTpdCbg ?? district.currentDemandTpd, 1)} TPD.
              {district.pipelineDistanceKm != null ? ` Nearest pipeline ${fmt(district.pipelineDistanceKm, 1)} km.` : ""}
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
