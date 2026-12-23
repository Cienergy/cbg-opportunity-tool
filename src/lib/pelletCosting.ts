import { FEED_BY_ID, type FeedId } from "./feedCatalog";
import { machineById, type InventoryConfig } from "./plantInventory";
import type { BalanceLine, LandLine, MixLine, ProductKind, SizedMachine, TankSize } from "./plantDesign";

/** Gujarat Cienergy briquette workbook, 11 Oct 2026. Rates are the 2-line Production sheet. */
export type SbfFeedSpec = {
  /** Inlet moisture used for drying and the rate table. */
  moisture: number;
  /** Rate-limited output of a 2-line plant, TPH. */
  twoLineTph: number;
  shredder: boolean;
  dryerMonths: number;
  /** Straw and cane trash are handled as bales on the Loader sheet. */
  baled: boolean;
  mappedFrom?: string;
};

export const SBF_FEED: Partial<Record<FeedId, SbfFeedSpec>> = {
  paddy: { moisture: 0.25, twoLineTph: 3, shredder: true, dryerMonths: 5, baled: true },
  wheat: { moisture: 0.25, twoLineTph: 3, shredder: true, dryerMonths: 5, baled: true, mappedFrom: "Paddy straw rates" },
  maize: { moisture: 0.2, twoLineTph: 2.65, shredder: true, dryerMonths: 2.5, baled: false, mappedFrom: "Cane trash rates" },
  mustard: { moisture: 0.15, twoLineTph: 4.5, shredder: false, dryerMonths: 0, baled: false, mappedFrom: "Mustard husk rates" },
  cotton: { moisture: 0.175, twoLineTph: 3.5, shredder: false, dryerMonths: 5, baled: false },
  cane: { moisture: 0.2, twoLineTph: 2.65, shredder: true, dryerMonths: 2.5, baled: true },
  soybean: { moisture: 0.15, twoLineTph: 4.5, shredder: false, dryerMonths: 0, baled: false, mappedFrom: "Soya husk rates" },
  napier: { moisture: 0.7, twoLineTph: 4.15, shredder: false, dryerMonths: 5, baled: false },
  sawdust: { moisture: 0.3, twoLineTph: 4, shredder: false, dryerMonths: 5, baled: false },
  bagasse: { moisture: 0.5, twoLineTph: 4.15, shredder: false, dryerMonths: 0, baled: false },
};

const GST = 0.18;
const ENGINEERING = 0.05;
const HANDLING_LOSS = 0.03;
const HAMMER_INLET = 0.15;
const DRYER_TRIGGER = 0.15;
const MILL_EFFICIENCY = 0.66;
const SOLAR_RATE = 6.5;
const SOLAR_HOURS = 8;
const SQFT_M2 = 0.09290304;
const BASE_LINES = 4;
const BASE_PLOT_SQFT = 65000;
const BASE_RENT_LAKH = 46.8;
const OVERHEAD_LAKH = 30.72;
const CORPORATE_LAKH = 25.8;
const HAUL_KM = 50;
const HAUL_RS_PER_KM_T = 6;
const HELPER_WAGE = 22000.42;
const MNRE_LAKH_PER_TPH = 9;
const MNRE_CAP_LAKH = 45;
const GJ_STATE_SUBSIDY_LAKH = 4;

type Tariff = {
  base: number;
  wheeling: number;
  fac: number;
  duty: number;
  tax: number;
  demand: number;
  zones: { hours: number; penalty: number }[];
};

const TARIFF: Record<string, Tariff> = {
  GJ: {
    base: 4.2,
    wheeling: 0.81,
    fac: 2.45,
    duty: 0.15,
    tax: 0.279,
    demand: 180,
    zones: [
      { hours: 1, penalty: 0.85 },
      { hours: 6, penalty: -0.6 },
      { hours: 9, penalty: 0 },
      { hours: 4, penalty: 0.85 },
    ],
  },
  MH: {
    base: 8.44,
    wheeling: 0.81,
    fac: 0.5,
    duty: 0.075,
    tax: 0.279,
    demand: 650,
    zones: [
      { hours: 6, penalty: 0 },
      { hours: 3, penalty: 0 },
      { hours: 8, penalty: -1 },
      { hours: 3, penalty: 2.1 },
    ],
  },
};

export type SbfEconomics = {
  lines: number;
  pairs: number;
  capacityTph: number;
  processLoss: number;
  powerTariff: number;
  labourLakh: number;
  rmRate: number;
  dryerLakh: number;
  rentLakh: number;
  loaderLakh: number;
  transportLakh: number;
  overheadLakh: number;
  corporateLakh: number;
  centralSubsidyLakh: number;
  stateSubsidyLakh: number;
};

export type SbfCase = {
  route: string;
  outputTpd: number;
  feedTpd: number;
  annualFeedT: number;
  annualOutputT: number;
  mix: { id: FeedId; label: string; useKtpa: number; share: number; tpd: number }[];
  weightedMoisture: number;
  weightedTs: number;
  tanks: TankSize[];
  machines: SizedMachine[];
  balance: BalanceLine[];
  land: {
    lines: LandLine[];
    builtM2: number;
    roadM2: number;
    greenM2: number;
    totalM2: number;
    acres: number;
    hectares: number;
  };
  connectedKw: number;
  runningKw: number;
  dailyKwh: number;
  notes: string[];
  capex: { section: string; count: string; quantity: string; costLakh: number }[];
  capexLakh: number;
  equipmentLakh: number;
  civilLakh: number;
  rmLakh: number;
  economics: SbfEconomics;
};

function n(v: number) {
  return Number.isFinite(v) ? v : 0;
}

function costLakh(inv: InventoryConfig, id: string, fallback: number) {
  const spec = machineById(inv, id);
  return spec && Number.isFinite(spec.costLakh) ? spec.costLakh : fallback;
}

function hpOf(inv: InventoryConfig, id: string, fallbackHp: number) {
  const spec = machineById(inv, id);
  if (spec && spec.motorKw > 0) return spec.motorKw / 0.746;
  return fallbackHp;
}

function processLoss(inletMoisture: number, productMoisture: number) {
  const dried = Math.min(Math.max(inletMoisture, 0), 0.85);
  const product = Math.min(Math.max(productMoisture, 0.01), 0.4);
  const retained = ((1 - dried) * (1 - HANDLING_LOSS)) / (1 - product);
  return Math.min(0.8, Math.max(0, 1 - retained));
}

function gridRate(
  stateCode: string,
  connectedKw: number,
  hours: number,
  days: number,
  dryerMonths: number,
  dryerKwh: number,
  nonDryerKwh: number
) {
  const tariff = TARIFF[stateCode];
  if (!tariff || hours <= 0 || days <= 0) return null;
  const monthlyKwh = (nonDryerKwh * hours * days) / 12 + (dryerKwh * hours * days * dryerMonths) / 12;
  if (monthlyKwh <= 0) return null;
  const energy = monthlyKwh * (tariff.base + tariff.wheeling + tariff.fac);
  const zoneHours = tariff.zones.reduce((s, z) => s + z.hours, 0) || hours;
  const tod = tariff.zones.reduce((s, z) => s + monthlyKwh * (z.hours / zoneHours) * z.penalty, 0);
  const billDemand = connectedKw * 0.8 * 0.75;
  const demand = tariff.demand * billDemand;
  const duty = (energy + tod + demand) * tariff.duty;
  const tax = monthlyKwh * 0.845 * tariff.tax;
  return (energy + tod + demand + duty + tax) / monthlyKwh;
}

function loaderDaily(actualHours: number, unitCr: number, count: number, dieselLph: number) {
  const driversEach = actualHours > 20 ? 3 : actualHours > 8 ? 2 : 1;
  const driver = count * driversEach * 1000;
  const diesel = count * dieselLph * 100 * Math.max(actualHours, 0);
  const routineRate = dieselLph >= 4 ? 0.05 : 0.06;
  const majorRate = dieselLph >= 4 ? 0.08 : 0.1;
  const routine = (count * unitCr * 1e7 * routineRate) / 300;
  const major = (count * unitCr * 1e7 * majorRate) / 300;
  return driver + diesel + routine + major;
}

export function designSbfCase(opts: {
  product: Exclude<ProductKind, "cbg">;
  mix: MixLine[];
  inv: InventoryConfig;
  targetOutputTpd?: number | null;
  days: number;
  hours: number;
  stateCode?: string | null;
}): SbfCase | null {
  const { product, inv, days, hours } = opts;
  const usable = opts.mix
    .map((line) => ({ id: line.id, useKtpa: Math.max(0, n(line.useKtpa)), spec: SBF_FEED[line.id] }))
    .filter((line) => line.useKtpa > 0 && line.spec);
  if (!usable.length || days <= 0 || hours <= 0) return null;

  const feedKtpa0 = usable.reduce((s, l) => s + l.useKtpa, 0);
  const moisture =
    feedKtpa0 > 0 ? usable.reduce((s, l) => s + l.useKtpa * (l.spec?.moisture ?? 0), 0) / feedKtpa0 : 0;
  const needsDryer = usable.some((l) => (l.spec?.moisture ?? 0) >= DRYER_TRIGGER - 1e-9);
  const dryerMonths = needsDryer ? Math.max(...usable.map((l) => l.spec?.dryerMonths ?? 0)) : 0;
  const hammerInlet = needsDryer ? HAMMER_INLET : moisture;
  const productMoisture = product === "pellet" ? inv.pelletTargetMoisture : inv.briquetteTargetMoisture;
  const loss = processLoss(hammerInlet, productMoisture);
  const yieldFrac = 1 - loss;

  const fullFeedTpd = (feedKtpa0 * 1000) / days;
  const fullOut = fullFeedTpd * yieldFrac;
  let scale = 1;
  if (opts.targetOutputTpd && opts.targetOutputTpd > 0 && fullOut > opts.targetOutputTpd) {
    scale = opts.targetOutputTpd / fullOut;
  }
  const scaled = usable.map((l) => ({ ...l, useKtpa: l.useKtpa * scale }));
  const feedKtpa = scaled.reduce((s, l) => s + l.useKtpa, 0);
  const feedTpd = (feedKtpa * 1000) / days;
  const outputTpd = feedTpd * yieldFrac;
  const annualFeedT = feedKtpa * 1000;
  const annualOutputT = outputTpd * days;
  const twoLineTph =
    feedKtpa > 0 ? scaled.reduce((s, l) => s + l.useKtpa * (l.spec?.twoLineTph ?? 0), 0) / feedKtpa : 0;
  const oneLineTph = twoLineTph / 2;
  const requiredTph = outputTpd / hours;
  const dutyLines = Math.max(1, Math.ceil(requiredTph / Math.max(oneLineTph, 0.01) - 1e-9));
  const pairs = Math.max(1, Math.ceil(dutyLines / 2));
  const lines = pairs * 2;
  const capacityTph = oneLineTph * lines;
  const needsShredder = scaled.some((l) => l.spec?.shredder);
  const productName = product === "pellet" ? "Pellet" : "Briquette";

  const machines: SizedMachine[] = [];
  const add = (
    id: string,
    name: string,
    section: string,
    count: number,
    unitCostLakh: number,
    hp: number,
    loading: number,
    duty: string,
    capacity: number
  ) => {
    if (count <= 0) return { connected: 0, running: 0, inclGst: 0 };
    const connected = hp * count * 0.746;
    const running = connected * loading;
    const inclGst = unitCostLakh * (1 + GST) * count;
    machines.push({
      id,
      name,
      section,
      count,
      duty,
      ratedCapacity: capacity,
      unit: "TPH",
      motorKwEach: hp * 0.746,
      motorKwTotal: connected,
      costLakh: inclGst,
      note: `Ex-GST ₹ ${(unitCostLakh / 100).toFixed(4)} Cr each, plus 18% GST.`,
    });
    return { connected, running, inclGst };
  };

  let connectedKw = 0;
  let runningWithDryer = 0;
  let dryerRunning = 0;
  let pmInclGst = 0;
  const take = (row: { connected: number; running: number; inclGst: number }) => {
    connectedKw += row.connected;
    runningWithDryer += row.running;
    pmInclGst += row.inclGst;
  };

  if (needsShredder) {
    take(add("sbf-shredder", "Shredder system", "Feed preparation", pairs, costLakh(inv, "sbf-shredder", 85), hpOf(inv, "sbf-shredder", 183.5), 0.6, `${pairs} shredder systems for ${lines} lines`, 5));
  } else {
    take(add("sbf-belt", "Belt feeders and conveyors", "Feed preparation", pairs, costLakh(inv, "sbf-belt", 15), hpOf(inv, "sbf-belt", 15), 0.55, "Used when the blend does not need a shredder", 5));
  }
  if (needsDryer) {
    const dryer = add("sbf-dryer", "Dryer system", "Feed preparation", pairs, costLakh(inv, "sbf-dryer", 57.36), hpOf(inv, "sbf-dryer", 103), 0.55, `Dry to ${(HAMMER_INLET * 100).toFixed(0)}% before the hammer mill`, 5);
    dryerRunning = dryer.running;
    take(dryer);
  }
  take(add("sbf-electrical", "Electricals and controls", "Utilities", 1, costLakh(inv, "sbf-electrical", 41.39), 0, 0, "One set per plant", 1));
  take(add("sbf-hammer", "Hammer mill system", "Size reduction", pairs, costLakh(inv, "sbf-hammer", 62.06), hpOf(inv, "sbf-hammer", 330.5), 0.6, `${lines} lines`, 5));
  const millId = product === "pellet" ? "sbf-pellet" : "sbf-briq";
  const millCost = costLakh(inv, millId, product === "pellet" ? 79 : 50);
  const millHp = hpOf(inv, millId, product === "pellet" ? 410 : 240);
  take(add(millId, product === "pellet" ? "Pellet line, two presses" : "Briquette line, two presses", product === "pellet" ? "Pellet line" : "Briquette line", pairs, millCost, millHp, 0.6, `${capacityTph.toFixed(2)} TPH demonstrated`, 2.5));
  take(add("sbf-fire", "Fire fighting system", "Utilities", 1, costLakh(inv, "sbf-fire", 25), hpOf(inv, "sbf-fire", 10), 0.55, "One set per plant", 1));
  take(add("sbf-compressor", "Air compressor, plumbing, and cooling tower", "Utilities", 1, costLakh(inv, "sbf-compressor", 5.09), hpOf(inv, "sbf-compressor", 10), 0.55, "One set per plant", 1));
  take(add("sbf-tractor", "Tractor with loader", "Material handling", pairs, costLakh(inv, "sbf-tractor", 15.5), 0, 0, "One tractor set per line pair", 1));
  take(add("sbf-grabber", "Grabber", "Material handling", pairs, costLakh(inv, "sbf-grabber", 4.7), 0, 0, "One grabber per line pair", 1));
  take(add("sbf-weigh", "Weigh bridge", "Utilities", 1, costLakh(inv, "sbf-weigh", 15.5), 0, 0, "One per plant", 1));
  take(add("sbf-transformer", "Transformer setup", "Utilities", 1, costLakh(inv, "sbf-transformer", 39.1), 0, 0, "800 kVA class", 1));
  take(add("sbf-lighting", "Plant lighting, electricals, furniture, and fixtures", "Utilities", 1, costLakh(inv, "sbf-lighting", 25), 0, 0, "One set per plant", 1));
  take(add("sbf-contingency", "P&M contingency", "Utilities", 1, costLakh(inv, "sbf-contingency", 20), 0, 0, "Plant and machinery contingency", 1));

  // Details L227 adds 25 kWh times the 0.6 loading factor to the load without the dryer.
  const nonDryerKwh = runningWithDryer - dryerRunning + 25 * 0.6;
  const engineeringLakh = pmInclGst * ENGINEERING;
  const capexLakh = pmInclGst + engineeringLakh;
  const rmRate = product === "pellet" ? 0.12 : 0.1;
  const rmLakh = pmInclGst * rmRate;

  const stateCode = opts.stateCode || "";
  const grid = gridRate(stateCode, connectedKw, hours, days, dryerMonths, dryerRunning, nonDryerKwh);
  const gridRateRs = grid ?? inv.powerTariff;
  const solarHours = Math.min(SOLAR_HOURS, hours);
  const powerTariff = grid == null ? gridRateRs : (gridRateRs * (hours - solarHours) + SOLAR_RATE * solarHours) / hours;

  const dryerOutputTph = 2.5 * (pairs / 2);
  const wetKg = dryerOutputTph > 0 ? (dryerOutputTph * 1000 * (1 - HAMMER_INLET)) / Math.max(1 - moisture, 0.05) : 0;
  const waterKg = needsDryer ? Math.max(0, wetKg - dryerOutputTph * 1000) : 0;
  const fuelKg = waterKg > 0 ? (waterKg * 540) / (0.7 * 0.75 * 4400) : 0;
  const fuelRsPerT = dryerOutputTph > 0 ? ((fuelKg * 6) / dryerOutputTph) : 0;
  // Details C324 = dryer running kWh times the blended tariff, stored as ₹/t.
  const dryerPowerRsPerT = needsDryer ? dryerRunning * powerTariff : 0;
  const dryerManpowerRsPerT = waterKg > 0 && annualOutputT > 0 ? (4 * 2 * 25000 * 12) / annualOutputT : 0;
  const dryerRsPerT = (fuelRsPerT + dryerPowerRsPerT + dryerManpowerRsPerT) * (dryerMonths / 12);
  const dryerLakh = (dryerRsPerT * annualOutputT) / 1e5;

  const shifts = 3;
  const tech = pairs * 2;
  const helpers = lines * shifts + lines / 2;
  const shredHelpers = needsShredder ? lines * (shifts - 1) + lines / 2 : 0;
  const drivers = pairs * (shifts - 1) + pairs;
  const labourRs =
    1 * 100000 * 12 +
    tech * 35000 * 12 +
    helpers * HELPER_WAGE * 12 +
    1 * 45000 * 12 +
    3 * 40000 * 12 +
    drivers * 35000 * 12 +
    shredHelpers * HELPER_WAGE * 12;
  const labourLakh = labourRs / 1e5;

  const plotScale = lines / BASE_LINES;
  const plotSqft = BASE_PLOT_SQFT * plotScale;
  const plotM2 = plotSqft * SQFT_M2;
  const rentLakh = BASE_RENT_LAKH * plotScale;
  const coveredM2 = plotM2 * 0.4;
  const openM2 = plotM2 * 0.6;

  const looseTpd = scaled.filter((l) => !l.spec?.baled).reduce((s, l) => s + (l.useKtpa * 1000) / days, 0);
  const baleTpd = scaled.filter((l) => l.spec?.baled).reduce((s, l) => s + (l.useKtpa * 1000) / days, 0);
  const tractorTph = 40.425 * (150 / 700);
  const tractorNeed = looseTpd > 0 ? looseTpd / (tractorTph * hours) : 0;
  const tractorNos = looseTpd > 0 ? Math.min(Math.max(1, Math.ceil(tractorNeed - 1e-9)), 2) : 0;
  const bucketNeed = outputTpd / (40.425 * hours);
  const bucketNos = outputTpd > 0 ? Math.min(Math.max(1, Math.ceil(bucketNeed - 1e-9)), 2) : 0;
  const teleTph = (200 / 1000) * (60 / 2.05) * 0.75;
  const teleNeed = baleTpd > 0 ? baleTpd / (teleTph * hours) : 0;
  const teleNos = baleTpd > 0 ? Math.min(Math.max(1, Math.ceil(teleNeed - 1e-9)), 2) : 0;
  const tractorHours = tractorTph > 0 ? looseTpd / tractorTph : 0;
  const bucketHours = outputTpd / 40.425;
  const teleHours = teleTph > 0 ? baleTpd / teleTph : 0;
  const tractorDaily = tractorNos > 0 ? loaderDaily(tractorHours, 0.2, tractorNos, 4) : 0;
  const bucketDaily = bucketNos > 0 ? loaderDaily(bucketHours, 0.2, bucketNos, 4) : 0;
  // The Loader sheet keeps the telescopic maintenance line even when the bale count is zero.
  const teleDaily =
    teleNos > 0
      ? loaderDaily(teleHours, 0.2, teleNos, 3.5)
      : 1000 + (bucketNos * 0.2 * 1e7 * 0.06) / 300 + (bucketNos * 0.2 * 1e7 * 0.1) / 300;
  const loaderLakh = annualOutputT > 0 ? ((tractorDaily + teleDaily + bucketDaily) * days) / 1e5 : 0;
  const transportLakh = (annualOutputT * HAUL_KM * HAUL_RS_PER_KM_T) / 1e5;

  const mix = scaled.map((l) => ({
    id: l.id,
    label: FEED_BY_ID[l.id].label,
    useKtpa: l.useKtpa,
    share: feedKtpa > 0 ? l.useKtpa / feedKtpa : 0,
    tpd: (l.useKtpa * 1000) / days,
  }));
  const weightedTs = 1 - moisture;
  const rawM3 = (feedTpd * inv.rawStorageDays) / Math.max(inv.yardBulkDensity, 0.05);
  const finM3 = (outputTpd * inv.finishedStorageDays) / (product === "pellet" ? 0.65 : 0.7);
  const tanks: TankSize[] = [
    {
      name: "Raw-material store",
      section: "Storage",
      count: 1,
      volumeM3: rawM3,
      diameterM: 0,
      heightM: inv.yardStackHeightM,
      footprintM2: coveredM2,
      note: `${inv.rawStorageDays} days of feed. Plot share is the covered shed.`,
    },
    {
      name: "Finished store",
      section: "Storage",
      count: 1,
      volumeM3: finM3,
      diameterM: 0,
      heightM: 0,
      footprintM2: openM2,
      note: `${inv.finishedStorageDays} days of product. Open yard is 60% of the plot.`,
    },
  ];

  const notes = [
    `${productName} lines follow the Production sheet rate-limited TPH. A 2-line module is the purchase unit, so equipment is counted in pairs of lines.`,
    `Process loss is ${(loss * 100).toFixed(2)}%: 3% handling, hammer-mill inlet ${(hammerInlet * 100).toFixed(1)}%, product moisture ${(productMoisture * 100).toFixed(0)}%.`,
    `Hours are ${hours} per day and ${days} days per year. Repairs are ${(rmRate * 100).toFixed(0)}% of P&M including GST.`,
    needsDryer
      ? `Dryer is on because at least one feed is at or above 15% moisture. Dryer months used for cost: ${dryerMonths}.`
      : "Dryer is off because every selected feed is below 15% moisture.",
    needsShredder ? "Shredder systems are included because the blend contains a shredder feed." : "Belt feeders replace the shredder because no selected feed needs shredding.",
    "Capex is P&M including 18% GST, plus engineering at 5% of that P&M. Land is rented. Carbon credits are outside this case.",
  ];
  const mapped = scaled.filter((l) => l.spec?.mappedFrom).map((l) => `${FEED_BY_ID[l.id].label} uses ${l.spec?.mappedFrom}`);
  if (mapped.length) notes.push(mapped.join(". ") + ".");
  if (scale < 0.999) notes.push("Feed quantities were scaled down to the output cap.");
  if (lines !== dutyLines) notes.push(`Duty needs ${dutyLines} lines. Equipment is installed as ${lines} lines.`);

  const centralSubsidyLakh = Math.min((capacityTph / MILL_EFFICIENCY) * MNRE_LAKH_PER_TPH, MNRE_CAP_LAKH);
  const stateSubsidyLakh = stateCode === "GJ" ? GJ_STATE_SUBSIDY_LAKH : 0;

  return {
    route: needsDryer ? `${productName} line with drying` : `${productName} line, feed below 15% moisture`,
    outputTpd,
    feedTpd,
    annualFeedT,
    annualOutputT,
    mix,
    weightedMoisture: moisture,
    weightedTs,
    tanks,
    machines,
    balance: [
      { label: "Lines", value: String(lines), basis: `${capacityTph.toFixed(2)} TPH demonstrated · ${requiredTph.toFixed(2)} TPH required` },
      { label: "Feed intake", value: `${feedTpd.toFixed(1)} TPD`, basis: `${annualFeedT.toFixed(0)} t/year over ${days} days` },
      { label: "Process loss", value: `${(loss * 100).toFixed(2)}%`, basis: "3% handling and moisture correction to product moisture" },
      { label: "Finished output", value: `${outputTpd.toFixed(2)} TPD`, basis: `${annualOutputT.toFixed(0)} t/year · ${hours} h/day` },
      { label: "Mix moisture", value: `${(moisture * 100).toFixed(1)}%`, basis: needsDryer ? "Dryer brings hammer-mill feed to 15%" : "Below the 15% dryer trigger" },
      { label: "Power tariff", value: `₹ ${powerTariff.toFixed(2)}/kWh`, basis: grid == null ? "Inventory tariff" : `${stateCode} grid bill blended with 8 solar hours` },
    ],
    land: {
      lines: [
        { section: "Covered shed", basis: `40% of the ${plotSqft.toFixed(0)} sq ft plot, scaled from the 4-line 65,000 sq ft case`, areaM2: coveredM2 },
        { section: "Open yard", basis: "60% of the plot", areaM2: openM2 },
      ],
      builtM2: coveredM2,
      roadM2: 0,
      greenM2: openM2,
      totalM2: plotM2,
      acres: plotM2 / 4046.86,
      hectares: plotM2 / 10000,
    },
    connectedKw,
    runningKw: nonDryerKwh,
    dailyKwh: nonDryerKwh * hours,
    notes,
    capex: [
      ...machines.map((m) => ({
        section: m.section,
        count: String(m.count),
        quantity: m.name,
        costLakh: m.costLakh,
      })),
      { section: "Engineering", count: "1", quantity: "Design, documentation, supervision, and approvals, 5% of P&M", costLakh: engineeringLakh },
    ],
    capexLakh,
    equipmentLakh: pmInclGst,
    civilLakh: engineeringLakh,
    rmLakh,
    economics: {
      lines: lines,
      pairs,
      capacityTph,
      processLoss: loss,
      powerTariff,
      labourLakh,
      rmRate,
      dryerLakh,
      rentLakh,
      loaderLakh,
      transportLakh,
      overheadLakh: OVERHEAD_LAKH,
      corporateLakh: CORPORATE_LAKH,
      centralSubsidyLakh,
      stateSubsidyLakh,
    },
  };
}
