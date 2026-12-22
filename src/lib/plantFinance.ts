import { priceFor, stateCodeOf, type FeedId } from "./feedCatalog";
import type { InventoryConfig } from "./plantInventory";
import type { PlantDesign } from "./plantDesign";

export type FinanceResult = {
  stateCode: string;
  lines: { id: FeedId; label: string; tonnes: number; price: number; costLakh: number }[];
  feedstockLakh: number;
  weightedPrice: number;
  pricePass: boolean;
  machineLakh: number;
  civilLakh: number;
  capexLakh: number;
  powerLakh: number;
  labourLakh: number;
  opexLakh: number;
  productRevenueLakh: number;
  fomRevenueLakh: number;
  revenueLakh: number;
  ebitdaLakh: number;
  paybackYears: number | null;
  govSupport: string | null;
};

export function financePlant(opts: {
  design: PlantDesign;
  state: string | null | undefined;
  stateCode?: string | null;
  govSupport?: string | null;
  inv: InventoryConfig;
}): FinanceResult {
  const { design, inv } = opts;
  const stateCode = stateCodeOf(opts.state, opts.stateCode);
  const lines = design.mix.map((m) => {
    const price = priceFor(stateCode, m.id, inv.pelletPrices);
    const tonnes = m.useKtpa * 1000;
    return { id: m.id, label: m.label, tonnes, price, costLakh: (tonnes * price) / 1e5 };
  });
  const feedstockLakh = lines.reduce((s, l) => s + l.costLakh, 0);
  const tonnes = lines.reduce((s, l) => s + l.tonnes, 0);
  const weightedPrice = tonnes > 0 ? (feedstockLakh * 1e5) / tonnes : 0;
  const machineLakh = design.machines.reduce((s, m) => s + m.costLakh, 0);
  const civilLakh = machineLakh * inv.civilPct;
  const capexLakh = machineLakh + civilLakh;
  const powerLakh = (design.runningKw * design.hoursPerDay * design.operatingDays * inv.powerTariff) / 1e5;
  const labourLakh = inv.labourLakhPerYear;
  const opexLakh = feedstockLakh + powerLakh + labourLakh;

  const productRevenueLakh =
    design.product === "cbg"
      ? (design.annualOutputT * 1000 * inv.cbgPricePerKg) / 1e5
      : (design.annualOutputT * (design.product === "pellet" ? inv.pelletPricePerT : inv.briquettePricePerT)) / 1e5;
  const fomRevenueLakh =
    design.product === "cbg" ? (design.annualOutputT * inv.fomTPerTCbg * inv.fomPricePerT) / 1e5 : 0;
  const revenueLakh = productRevenueLakh + fomRevenueLakh;
  const ebitdaLakh = revenueLakh - opexLakh;
  const paybackYears = ebitdaLakh > 0 ? capexLakh / ebitdaLakh : null;

  return {
    stateCode,
    lines,
    feedstockLakh,
    weightedPrice,
    pricePass: weightedPrice > 0 && weightedPrice <= inv.priceCutoff,
    machineLakh,
    civilLakh,
    capexLakh,
    powerLakh,
    labourLakh,
    opexLakh,
    productRevenueLakh,
    fomRevenueLakh,
    revenueLakh,
    ebitdaLakh,
    paybackYears,
    govSupport: opts.govSupport ?? null,
  };
}
