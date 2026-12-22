import { priceFor, stateCodeOf, type FeedId } from "./feedCatalog";
import type { InventoryConfig } from "./plantInventory";
import type { PlantDesign } from "./plantDesign";
import { capitalSubsidy, type StateSubsidyPolicy } from "./plantSubsidy";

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
  lfomRevenueLakh: number;
  rmLakh: number;
  revenueLakh: number;
  ebitdaLakh: number;
  paybackYears: number | null;
  govSupport: string | null;
  centralOn: boolean;
  stateOn: boolean;
  eligibleShare: number;
  centralSubsidyLakh: number;
  stateSubsidyLakh: number;
  subsidyLakh: number;
  netCapexLakh: number;
  statePolicy: StateSubsidyPolicy | null;
};

export function financePlant(opts: {
  design: PlantDesign;
  state: string | null | undefined;
  stateCode?: string | null;
  govSupport?: string | null;
  inv: InventoryConfig;
  centralSubsidy?: boolean;
  stateSubsidy?: boolean;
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
  const packaged = design.product === "cbg" && design.capexLakh > 0;
  const machineLakh = packaged ? design.equipmentLakh : design.machines.reduce((s, m) => s + m.costLakh, 0);
  const civilLakh = packaged ? design.civilLakh : machineLakh * inv.civilPct;
  const capexLakh = packaged ? design.capexLakh : machineLakh + civilLakh;
  const powerKwh = design.product === "cbg" && design.dailyKwh > 0 ? design.dailyKwh : design.runningKw * design.hoursPerDay;
  const powerLakh = (powerKwh * design.operatingDays * inv.powerTariff) / 1e5;
  const labourLakh = inv.labourLakhPerYear;
  const rmLakh = design.product === "cbg" ? design.rmLakh : 0;
  const opexLakh = feedstockLakh + powerLakh + labourLakh + rmLakh;

  const productRevenueLakh =
    design.product === "cbg"
      ? (design.annualOutputT * 1000 * inv.cbgPricePerKg) / 1e5
      : (design.annualOutputT * (design.product === "pellet" ? inv.pelletPricePerT : inv.briquettePricePerT)) / 1e5;
  const sellFactor = 1 - (inv.handlingLoss ?? 0.1);
  const fomRevenueLakh =
    design.product === "cbg" ? (design.fomTpd * design.operatingDays * sellFactor * inv.fomPricePerT) / 1e5 : 0;
  const lfomRevenueLakh =
    design.product === "cbg" ? (design.lfomSellTpd * design.operatingDays * sellFactor * (inv.lfomPricePerT ?? 1000)) / 1e5 : 0;
  const revenueLakh = productRevenueLakh + fomRevenueLakh + lfomRevenueLakh;
  const ebitdaLakh = revenueLakh - opexLakh;
  const centralOn = Boolean(opts.centralSubsidy) && design.product === "cbg";
  const stateOn = Boolean(opts.stateSubsidy) && design.product === "cbg";
  const subsidy = capitalSubsidy({ design, inv, stateCode, capexLakh, centralOn });
  const centralSubsidyLakh = subsidy.centralLakh;
  const stateSubsidyLakh = subsidy.stateLakh;
  const subsidyLakh = (centralOn ? centralSubsidyLakh : 0) + (stateOn ? stateSubsidyLakh : 0);
  const netCapexLakh = Math.max(0, capexLakh - subsidyLakh);
  const paybackYears = ebitdaLakh > 0 ? netCapexLakh / ebitdaLakh : null;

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
    lfomRevenueLakh,
    rmLakh,
    revenueLakh,
    ebitdaLakh,
    paybackYears,
    govSupport: opts.govSupport ?? null,
    centralOn,
    stateOn,
    eligibleShare: subsidy.eligibleShare,
    centralSubsidyLakh,
    stateSubsidyLakh,
    subsidyLakh,
    netCapexLakh,
    statePolicy: subsidy.statePolicy,
  };
}
