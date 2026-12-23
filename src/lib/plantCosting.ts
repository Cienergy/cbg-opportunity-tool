import { FEED_BY_ID, type FeedId } from "./feedCatalog";
import type { InventoryConfig } from "./plantInventory";
import type { BalanceLine, LandLine, MixLine, SizedMachine, TankSize } from "./plantDesign";

/** Design yield chain and digestion factors. Wheat, mustard, and cotton use the dry-stalk set. */
export type CbgFeedSpec = {
  moisture: number;
  odm: number;
  biogasNm3PerT: number;
  ch4Share: number;
  olr: number;
  recycle: number;
  dilution: number;
  hydrolysis: boolean;
  hydrolysisDays: number;
  /** Napier dispatched yield is reduced by CBG purity; the other feeds are not. */
  purityOnYield: boolean;
  pretreat: "biogrinder" | "straw" | "none";
};

const MAIZE: CbgFeedSpec = {
  moisture: 0.15,
  odm: 0.71,
  biogasNm3PerT: 270.06,
  ch4Share: 0.5,
  olr: 2,
  recycle: 0.65,
  dilution: 8,
  hydrolysis: false,
  hydrolysisDays: 0,
  purityOnYield: false,
  pretreat: "straw",
};

export const CBG_FEED: Partial<Record<FeedId, CbgFeedSpec>> = {
  napier: { moisture: 0.75, odm: 0.83, biogasNm3PerT: 99.15, ch4Share: 0.55, olr: 3, recycle: 0.7, dilution: 1, hydrolysis: true, hydrolysisDays: 2, purityOnYield: true, pretreat: "biogrinder" },
  maize: MAIZE,
  wheat: { ...MAIZE, olr: 3 },
  mustard: { ...MAIZE, olr: 3 },
  cotton: { ...MAIZE, olr: 3 },
  paddy: { moisture: 0.2, odm: 0.83, biogasNm3PerT: 305.9, ch4Share: 0.55, olr: 3, recycle: 0.9, dilution: 7, hydrolysis: true, hydrolysisDays: 5, purityOnYield: false, pretreat: "straw" },
  cane: { moisture: 0.12, odm: 0.73, biogasNm3PerT: 260.94, ch4Share: 0.55, olr: 3, recycle: 0.95, dilution: 8, hydrolysis: true, hydrolysisDays: 5, purityOnYield: false, pretreat: "straw" },
  pressmud: { moisture: 0.7, odm: 0.7, biogasNm3PerT: 99.08, ch4Share: 0.55, olr: 2.5, recycle: 0.7, dilution: 2, hydrolysis: false, hydrolysisDays: 0, purityOnYield: false, pretreat: "biogrinder" },
  ofmsw: { moisture: 0.75, odm: 0.74, biogasNm3PerT: 83.22, ch4Share: 0.62, olr: 2.5, recycle: 0.7, dilution: 2, hydrolysis: false, hydrolysisDays: 0, purityOnYield: false, pretreat: "biogrinder" },
  soybean: { moisture: 0.2, odm: 0.77, biogasNm3PerT: 268.42, ch4Share: 0.54, olr: 2.5, recycle: 0.95, dilution: 7, hydrolysis: true, hydrolysisDays: 5, purityOnYield: false, pretreat: "straw" },
};

const DENSITY = 0.753;
const PURITY = 0.97;
const RECOVERY = 0.97;
const COMPRESSION_LOSS = 0.0135;
const SLURRY_DENSITY = 1100;
const WATER_DENSITY = 1000;
const TANK_FILL = 0.8;
const STANDARD_DIGESTER_M3 = Math.PI * (33 / 2) ** 2 * (12.5 - 1.5);
const DIGESTER_PACKAGE_CR = 8.22;
const SCREW_EFF = 0.35;
const SCREW_CAKE_TS = 0.35;
const DECANTER_EFF = 0.6;
const DECANTER_CAKE_TS = 0.45;
const FOM_TS = 0.6;
const H2S = 0.005;
const N2 = 0.005;
const BALANCE = 0.0015;
const H2O = 0.12;

export type CapexLine = {
  section: string;
  count: string;
  quantity: string;
  costLakh: number;
};

export type CbgCase = {
  outputTpd: number;
  feedTpd: number;
  mix: { id: FeedId; label: string; useKtpa: number; share: number; tpd: number; kgCbgPerT: number }[];
  weightedMoisture: number;
  weightedTs: number;
  slurryTpd: number;
  waterTpd: number;
  recycleTpd: number;
  digestateTpd: number;
  lfomTpd: number;
  lfomSellTpd: number;
  fomTpd: number;
  rawNm3Day: number;
  ch4Share: number;
  vsTpd: number;
  olr: number;
  theoreticalM3: number;
  digesterM3: number;
  digesterCount: number;
  hrtDays: number;
  digesterTs: number;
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
  capex: CapexLine[];
  capexLakh: number;
  equipmentLakh: number;
  civilLakh: number;
  connectedKw: number;
  dailyKwh: number;
  rmLakh: number;
  route: string;
  notes: string[];
};

function specOf(id: FeedId) {
  return CBG_FEED[id];
}

/** kg CBG per tonne of fresh feed at the mix methane share. */
export function cbgKgPerT(spec: CbgFeedSpec, ch4Share: number) {
  const ch4 = spec.biogasNm3PerT * ch4Share;
  const recovered = ch4 * RECOVERY;
  const atPurity = recovered / PURITY;
  const dispatched = atPurity * (1 - COMPRESSION_LOSS);
  const kg = dispatched * DENSITY;
  return spec.purityOnYield ? kg * PURITY : kg;
}

function units(need: number, rated: number, standby: number) {
  if (need <= 0 || rated <= 0) return 0;
  return Math.ceil(need / rated - 1e-9) + standby;
}

function tank(name: string, section: string, tpd: number, hours: number, density: number, heightM: number, note: string): TankSize | null {
  if (tpd <= 0) return null;
  const operating = ((tpd * 1000) / 24 / density) * hours;
  const gross = operating / TANK_FILL;
  const diameterM = Math.sqrt((4 * gross) / (Math.PI * heightM));
  return {
    name,
    section,
    count: 1,
    volumeM3: gross,
    diameterM,
    heightM,
    footprintM2: Math.PI * (diameterM / 2 + 1) ** 2,
    note,
  };
}

function machine(
  id: string,
  name: string,
  section: string,
  count: number,
  duty: string,
  rated: number,
  unit: SizedMachine["unit"],
  motorKw: number,
  costLakh: number,
  note: string
): SizedMachine | null {
  if (count <= 0) return null;
  return { id, name, section, count, duty, ratedCapacity: rated, unit, motorKwEach: motorKw, motorKwTotal: motorKw * count, costLakh, note };
}

type LineState = {
  id: FeedId;
  label: string;
  spec: CbgFeedSpec;
  tpd: number;
  lfom: number;
  lfomTs: number;
  lfomVs: number;
  slurry: number;
  slurryTs: number;
  water: number;
  recycle: number;
  digestate: number;
  digestateTs: number;
  filtrate: number;
  fomTs: number;
  freshVs: number;
};

function gasMass(rawNm3: number, ch4: number) {
  const co2 = Math.max(0, 1 - ch4 - H2S - N2 - BALANCE - H2O);
  const destroyKg = rawNm3 * ch4 * 0.716 + rawNm3 * co2 * 1.963 + rawNm3 * H2S * 1.517;
  const waterKg = rawNm3 * H2O * 0.803;
  return { destroyT: destroyKg / 1000, waterT: waterKg / 1000 };
}

function settle(lines: LineState[], ch4Share: number) {
  for (let iter = 0; iter < 24; iter++) {
    const raw = lines.reduce((s, l) => s + l.spec.biogasNm3PerT * l.tpd, 0);
    const gas = gasMass(raw, ch4Share);
    const cbgWeight = lines.map((line) => line.tpd * cbgKgPerT(line.spec, ch4Share));
    const cbgTotal = cbgWeight.reduce((s, v) => s + v, 0) || 1;
    for (const [index, line] of lines.entries()) {
      const ts = line.tpd * (1 - line.spec.moisture);
      const moist = line.tpd - ts;
      line.recycle = line.lfom * line.spec.recycle;
      const recTs = line.lfom > 0 ? line.recycle * (line.lfomTs / line.lfom) : 0;
      const recMoist = line.recycle - recTs;
      line.water = Math.max(0, line.spec.dilution * (ts + recTs) - recMoist - moist);
      line.slurry = line.tpd + line.recycle + line.water;
      line.slurryTs = ts + recTs;
      const share = cbgWeight[index] / cbgTotal;
      line.digestateTs = Math.max(0, line.slurryTs - gas.destroyT * share);
      const digestMoist = Math.max(0, line.slurry - line.slurryTs - gas.waterT * share);
      line.digestate = line.digestateTs + digestMoist;
      const cakeTs = line.digestateTs * SCREW_EFF;
      const cake = cakeTs / SCREW_CAKE_TS;
      line.filtrate = Math.max(0, line.digestate - cake);
      const filtTs = Math.max(0, line.digestateTs - cakeTs);
      const decTs = filtTs * DECANTER_EFF;
      const decCake = decTs / DECANTER_CAKE_TS;
      line.lfom = Math.max(0, line.filtrate - decCake);
      line.lfomTs = Math.max(0, filtTs - decTs);
      line.fomTs = cakeTs + decTs;
      line.freshVs = line.tpd * (1 - line.spec.moisture) * line.spec.odm;
      const recVs = line.lfomTs > 0 ? recTs * (line.lfomVs / line.lfomTs) : 0;
      const vsIn = line.freshVs + recVs;
      const vsOut = Math.max(0, vsIn - gas.destroyT * share);
      const screwVs = vsOut * SCREW_EFF;
      const filtVs = vsOut - screwVs;
      const decVs = filtVs * DECANTER_EFF;
      line.lfomVs = Math.max(0, filtVs - decVs);
    }
  }
}

function roundUpTenth(value: number) {
  return Math.ceil(value * 10 - 1e-9) / 10;
}

export function designCbgCase(opts: {
  mix: MixLine[];
  inv: InventoryConfig;
  targetOutputTpd?: number | null;
  days: number;
}): CbgCase | null {
  const days = opts.days;
  const usable = opts.mix
    .map((line) => ({ ...line, spec: specOf(line.id), def: FEED_BY_ID[line.id] }))
    .filter((line) => line.useKtpa > 0 && line.spec && line.def.cbg);
  if (!usable.length || days <= 0) return null;

  let mass = usable.map((line) => ({ ...line, useKtpa: line.useKtpa }));
  const massTotal = () => mass.reduce((s, l) => s + l.useKtpa, 0);

  const yieldsAt = (ch4: number) =>
    mass.map((line) => {
      const catalog = FEED_BY_ID[line.id].plantCbgTPerT;
      const saved = opts.inv.plantYields?.[line.id];
      const scale = saved && catalog > 0 && Math.abs(saved - catalog) > 0.0002 ? saved / catalog : 1;
      return (cbgKgPerT(line.spec!, ch4) * scale) / 1000;
    });

  let ch4 = 0.55;
  for (let pass = 0; pass < 6; pass++) {
    const y = yieldsAt(ch4);
    const feedT = massTotal() * 1000;
    const cbgT = mass.reduce((s, l, i) => s + l.useKtpa * 1000 * y[i], 0);
    const fullTpd = cbgT / days;
    if (opts.targetOutputTpd && opts.targetOutputTpd > 0 && fullTpd > opts.targetOutputTpd && fullTpd > 0) {
      const scale = opts.targetOutputTpd / fullTpd;
      mass = mass.map((line) => ({ ...line, useKtpa: line.useKtpa * scale }));
    }
    const cbgByLine = mass.map((line, i) => line.useKtpa * 1000 * y[i]);
    const cbgSum = cbgByLine.reduce((s, v) => s + v, 0) || 1;
    ch4 = mass.reduce((s, line, i) => s + line.spec!.ch4Share * (cbgByLine[i] / cbgSum), 0);
    void feedT;
  }

  const y = yieldsAt(ch4);
  const lines: LineState[] = mass.map((line) => ({
    id: line.id,
    label: line.def.label,
    spec: line.spec!,
    tpd: (line.useKtpa * 1000) / days,
    lfom: 0,
    lfomTs: 0,
    lfomVs: 0,
    slurry: 0,
    slurryTs: 0,
    water: 0,
    recycle: 0,
    digestate: 0,
    digestateTs: 0,
    filtrate: 0,
    fomTs: 0,
    freshVs: 0,
  }));
  settle(lines, ch4);

  const feedTpd = lines.reduce((s, l) => s + l.tpd, 0);
  const outputTpd = lines.reduce((s, l, i) => s + l.tpd * y[i], 0);
  const slurryTpd = lines.reduce((s, l) => s + l.slurry, 0);
  const waterTpd = lines.reduce((s, l) => s + l.water, 0);
  const recycleTpd = lines.reduce((s, l) => s + l.recycle, 0);
  const digestateTpd = lines.reduce((s, l) => s + l.digestate, 0);
  const lfomTpd = lines.reduce((s, l) => s + l.lfom, 0);
  const lfomSellTpd = lines.reduce((s, l) => s + l.lfom * (1 - l.spec.recycle), 0);
  const fomTpd = lines.reduce((s, l) => s + l.fomTs, 0) / FOM_TS;
  const filtrateTpd = lines.reduce((s, l) => s + l.filtrate, 0);
  const rawNm3Day = lines.reduce((s, l) => s + l.spec.biogasNm3PerT * l.tpd, 0);
  const vsTpd = lines.reduce((s, l) => {
    const recTs = l.lfom > 0 ? l.recycle * (l.lfomTs / l.lfom) : 0;
    const recVs = l.lfomTs > 0 ? recTs * (l.lfomVs / l.lfomTs) : 0;
    return s + l.freshVs + recVs;
  }, 0);
  const olrFeeds = lines.filter((l) => feedTpd > 0 && l.tpd / feedTpd >= 0.01);
  const olr = Math.min(...(olrFeeds.length ? olrFeeds : lines).map((l) => l.spec.olr));
  const theoreticalM3 = olr > 0 ? (vsTpd / olr) * 1000 : 0;
  const digesterM3 = opts.inv.maxDigesterM3 > 500 ? opts.inv.maxDigesterM3 : STANDARD_DIGESTER_M3;
  const digesterCount = Math.max(1, Math.ceil(theoreticalM3 / digesterM3 - 1e-9));
  const hrtDays = slurryTpd > 0 ? (digesterM3 * digesterCount) / slurryTpd : 0;
  const slurryTs = lines.reduce((s, l) => s + l.slurryTs, 0);
  const digesterTs = slurryTpd > 0 ? slurryTs / slurryTpd : 0;
  const weightedMoisture = feedTpd > 0 ? lines.reduce((s, l) => s + l.tpd * l.spec.moisture, 0) / feedTpd : 0;

  const hydPaddyTpd = lines.filter((l) => l.spec.hydrolysis && l.id !== "napier").reduce((s, l) => s + l.slurry, 0);
  const hydNapierTpd = lines.filter((l) => l.id === "napier" && l.spec.hydrolysis).reduce((s, l) => s + l.slurry, 0);
  const drySlurryTpd = lines.filter((l) => !l.spec.hydrolysis).reduce((s, l) => s + l.slurry, 0);
  const mixingTpd = lines.some((l) => l.spec.hydrolysis || l.spec.pretreat === "straw") ? slurryTpd : 0;

  const tanks = [
    tank("Mixing tank", "Slurry preparation", mixingTpd, 24, SLURRY_DENSITY, 10, "24 h of feed slurry, gross volume at 80% fill"),
    tank("Slurry tank", "Slurry preparation", drySlurryTpd, 2, SLURRY_DENSITY, 8, "2 h hold for feed that skips hydrolysis"),
    tank("Hydrolyser, straw and stalk", "Hydrolysis", hydPaddyTpd, 120, SLURRY_DENSITY, 10, "5 day hydrolysis hold, gross volume at 80% fill"),
    tank("Hydrolyser, Napier", "Hydrolysis", hydNapierTpd, 48, SLURRY_DENSITY, 8, "2 day hydrolysis hold, gross volume at 80% fill"),
    tank("Digester buffer", "Digestion", digestateTpd, 48, SLURRY_DENSITY, 10, "48 h of digestate"),
    tank("Screw-press tank", "Digestate", filtrateTpd, 2, SLURRY_DENSITY, 8, "2 h of screw-press filtrate"),
    tank("Decanter tank", "Digestate", lfomTpd, 2, SLURRY_DENSITY, 8, "2 h of liquid fertiliser"),
    tank("Water tank", "Utilities", recycleTpd + waterTpd, 24, WATER_DENSITY, 8, "24 h of recycle liquor and fresh water"),
  ].filter((row): row is TankSize => !!row);

  tanks.unshift({
    name: "Digester",
    section: "Digestion",
    count: digesterCount,
    volumeM3: digesterM3,
    diameterM: 33 * Math.sqrt(digesterM3 / STANDARD_DIGESTER_M3),
    heightM: 12.5,
    footprintM2: digesterCount * Math.PI * (16.5 * Math.sqrt(digesterM3 / STANDARD_DIGESTER_M3) + 2) ** 2,
    note: `Working volume. Theoretical volume ${theoreticalM3.toFixed(0)} m³ from ${vsTpd.toFixed(1)} t/d VS at OLR ${olr.toFixed(1)}. HRT ${hrtDays.toFixed(1)} days.`,
  });

  const bioTpd = lines.filter((l) => l.spec.pretreat === "biogrinder").reduce((s, l) => s + l.tpd, 0);
  const strawTpd = lines.filter((l) => l.spec.pretreat === "straw").reduce((s, l) => s + l.tpd, 0);
  const bioCount = units(bioTpd, 69, 1);
  const shredCount = units(strawTpd, 56, 1);
  const extruderCount = units(strawTpd / 2, 56, 1);
  const hammerCount = units(strawTpd / 2, 56, 1);
  const screwM3h = (digestateTpd * 1000) / 24 / SLURRY_DENSITY;
  const decanterM3h = (filtrateTpd * 1000) / 24 / SLURRY_DENSITY;
  const screwCount = units(screwM3h, 12, 1);
  const decanterCount = units(decanterM3h, 15, 1);
  const rawNm3h = rawNm3Day / 24;
  const flareCount = Math.max(1, Math.ceil((rawNm3h * 1.1) / 1000 - 1e-9));
  const cbgKgDay = outputTpd * 1000;
  const cascadeBanks = Math.max(1, Math.ceil((cbgKgDay * 1.1) / 5000 - 1e-9));

  const machines = [
    machine("cbg-biogrinder", "Biogrinder", "Feed preparation", bioCount, `${bioTpd.toFixed(1)} TPD wet feed`, 69, "TPH", 37, bioCount * 80, "Duty plus one standby. Capacity is 69 TPD."),
    machine("cbg-shredder", "Shredder", "Feed preparation", shredCount, `${strawTpd.toFixed(1)} TPD straw and stalk`, 56, "TPH", 90, shredCount * 100, "Duty plus one standby. Capacity is 56 TPD."),
    machine("cbg-extruder", "Extruder", "Feed preparation", extruderCount, `${(strawTpd / 2).toFixed(1)} TPD fibre`, 56, "TPH", 100, extruderCount * 110, "Half the straw and stalk rate, plus one standby."),
    machine("cbg-hammer", "Hammer mill", "Feed preparation", hammerCount, `${(strawTpd / 2).toFixed(1)} TPD fibre`, 56, "TPH", 90, hammerCount * 65, "Half the straw and stalk rate, plus one standby."),
    machine("cbg-digester", "CSTR digester", "Digestion", digesterCount, `${digesterM3.toFixed(0)} m³ each`, digesterM3, "m3", 0, digesterCount * DIGESTER_PACKAGE_CR * (digesterM3 / STANDARD_DIGESTER_M3) * 100, "Standard vessel is 33 m diameter and 12.5 m high, with 1.5 m freeboard."),
    machine("cbg-screw", "Screw press", "Digestate", screwCount, `${screwM3h.toFixed(1)} m³/h digestate`, 12, "TPH", 5.5, screwCount * 14, "12 m³/h each, duty plus one standby."),
    machine("cbg-decanter", "Decanter", "Digestate", decanterCount, `${decanterM3h.toFixed(1)} m³/h filtrate`, 15, "TPH", 18.5, decanterCount * 30, "15 m³/h each, duty plus one standby."),
    machine("cbg-upgrading", "Biogas upgrading and compression", "Gas handling", 1, `${rawNm3h.toFixed(0)} Nm³/h raw gas`, rawNm3h, "Nm3/h", 414 * (rawNm3Day / 49249), 1510 * (rawNm3Day / 49249), "Membrane package and compression, scaled with raw biogas."),
    machine("cbg-flare", "Gas flare", "Gas handling", flareCount, `${(rawNm3h * 1.1).toFixed(0)} Nm³/h`, 1000, "Nm3/h", 0, flareCount * 10, "Flare rate is raw gas plus a 10% margin."),
    machine("cbg-cascade", "Cascade bank", "Dispatch", cascadeBanks, `${(cbgKgDay * 1.1).toFixed(0)} kg storage`, 5000, "kW", 0, cascadeBanks * 60, "One day of CBG plus a 10% margin, 5,000 kg banks."),
  ].filter((row): row is SizedMachine => !!row);

  const scaleOut = outputTpd / 20;
  const scaleFeed = feedTpd / 230;
  const sizeScale = digesterM3 / STANDARD_DIGESTER_M3;
  const landAcres = roundUpTenth(outputTpd * 0.45 + 11);
  const landCr = 3.53 * (landAcres / 20);
  const pretreatCr =
    bioCount * 0.8 +
    shredCount * 1 +
    extruderCount * 1.1 +
    hammerCount * 0.65 +
    1.85 * Math.max(slurryTpd / 1202, 0.2);
  const adCr = digesterCount * DIGESTER_PACKAGE_CR * sizeScale + 0.9 * Math.max(digesterCount / 5, 0.4);
  const slsCr = screwCount * 0.14 + decanterCount * 0.3 + 0.8 * Math.max(digestateTpd / 1147, 0.2);
  const upgradeCr = 15.1 * (rawNm3Day / 49249) + flareCount * 0.1;
  const cascadeCr = cascadeBanks * 0.6 * 1.08333;
  const electricalCr = 3.1 * Math.max(scaleOut, 0.4);
  const civilCr = 5.3 * Math.max(scaleOut, 0.4);
  const supportCr = 3.4;
  const engineeringCr = 2;
  const auxCr = 0.02 * (pretreatCr + adCr + slsCr);
  const hwgCr = 0.7 * Math.max(scaleOut, 0.4);
  const mobileCr = 16.3 * Math.max(scaleOut, 0.2);
  const baggingCr = 1.3 * Math.max(fomTpd / 123, 0.3);
  const farmCr = 8.7 * Math.max(scaleFeed, 0.2);
  const beforeCont = landCr + pretreatCr + adCr + slsCr + upgradeCr + cascadeCr + electricalCr + civilCr + supportCr + engineeringCr + auxCr + hwgCr + mobileCr + baggingCr + farmCr;
  const contingencyCr = beforeCont * 0.025;
  const packages: [string, string, string, number][] = [
    ["Land and site preparation", "1", `${landAcres.toFixed(1)} acres`, landCr],
    ["Pretreatment and feed preparation", String(bioCount + shredCount + extruderCount + hammerCount), `${feedTpd.toFixed(0)} TPD feed`, pretreatCr],
    ["Digesters and digestion", String(digesterCount), `${digesterCount} × ${digesterM3.toFixed(0)} m³`, adCr],
    ["Solid-liquid separation", String(screwCount + decanterCount), `${screwCount} screw presses, ${decanterCount} decanters`, slsCr],
    ["Biogas upgrading and compression", "1", `${rawNm3Day.toFixed(0)} Nm³/day raw gas`, upgradeCr],
    ["Cascade storage and dispatch", String(cascadeBanks), `${cascadeBanks} banks`, cascadeCr],
    ["Other electrical", "1", "Transformer, MCC, SCADA, cabling, DG", electricalCr],
    ["Other civil", "1", "Buildings, racks, sheds", civilCr],
    ["Support services", "1", "Lab, commissioning, fire, RO", supportCr],
    ["Engineering and consultancy", "1", "Design and consultancy", engineeringCr],
    ["Auxiliary motors", "1", "2% of process packages", auxCr],
    ["Hot water generator", "1", "Digester and hydrolyser heat", hwgCr],
    ["Mobile cascades", "1", "Dispatch fleet", mobileCr],
    ["FOM bagging", "1", `${fomTpd.toFixed(0)} TPD FOM`, baggingCr],
    ["Farm machinery", "1", "Feedstock collection", farmCr],
    ["Contingency", "1", "2.5%", contingencyCr],
  ];
  const capex = packages.map(([section, count, quantity, cr]) => ({ section, count, quantity, costLakh: cr * 100 }));
  const capexLakh = capex.reduce((s, row) => s + row.costLakh, 0);
  const civilLakh = (landCr + civilCr + digesterCount * 3.5 * sizeScale) * 100;
  const equipmentLakh = capexLakh - civilLakh;

  const acresM2 = landAcres * 4046.86;
  const land = {
    lines: [
      { section: "Plant plot", basis: `${outputTpd.toFixed(1)} TPD × 0.45 + 11 acres, rounded up to 0.1 acre`, areaM2: acresM2 },
    ],
    builtM2: acresM2,
    roadM2: 0,
    greenM2: 0,
    totalM2: acresM2,
    acres: landAcres,
    hectares: acresM2 / 10000,
  };

  const strawShare = feedTpd > 0 ? strawTpd / feedTpd : 0;
  const route = strawShare >= 0.6 ? "Straw-led wet digestion" : strawShare <= 0.4 ? "Wet-feed digestion" : "Mixed-feed digestion";

  return {
    outputTpd,
    feedTpd,
    mix: mass.map((line, i) => ({
      id: line.id,
      label: line.def.label,
      useKtpa: line.useKtpa,
      share: massTotal() > 0 ? line.useKtpa / massTotal() : 0,
      tpd: (line.useKtpa * 1000) / days,
      kgCbgPerT: y[i] * 1000,
    })),
    weightedMoisture,
    weightedTs: 1 - weightedMoisture,
    slurryTpd,
    waterTpd,
    recycleTpd,
    digestateTpd,
    lfomTpd,
    lfomSellTpd,
    fomTpd,
    rawNm3Day,
    ch4Share: ch4,
    vsTpd,
    olr,
    theoreticalM3,
    digesterM3,
    digesterCount,
    hrtDays,
    digesterTs,
    tanks,
    machines,
    balance: [
      { label: "Feed intake", value: `${feedTpd.toFixed(1)} TPD`, basis: "Each feed is sized from its CBG yield and its share of the mix" },
      { label: "Mix solids", value: `${((1 - weightedMoisture) * 100).toFixed(1)}% TS`, basis: `Moisture ${(weightedMoisture * 100).toFixed(1)}%` },
      { label: "Recycled liquid", value: `${recycleTpd.toFixed(1)} TPD`, basis: "Liquid fertiliser returned at each feed's recycle ratio" },
      { label: "Fresh water", value: `${waterTpd.toFixed(1)} TPD`, basis: "Makeup to each feed's dilution ratio" },
      { label: "Slurry to digesters", value: `${slurryTpd.toFixed(0)} TPD`, basis: `Feed slurry solids ${(digesterTs * 100).toFixed(1)}% TS` },
      { label: "Volatile solids", value: `${vsTpd.toFixed(1)} TPD`, basis: `Fresh feed plus recycled VS. Design OLR ${olr.toFixed(1)} kg VS/m³/day` },
      { label: "Digester working volume", value: `${theoreticalM3.toFixed(0)} m³`, basis: "Daily VS ÷ OLR" },
      { label: "Digesters", value: `${digesterCount} × ${digesterM3.toFixed(0)} m³`, basis: `Theoretical volume divided by one digester, rounded up. HRT ${hrtDays.toFixed(1)} days` },
      { label: "Raw biogas", value: `${rawNm3Day.toFixed(0)} Nm³/day`, basis: `Methane share ${(ch4 * 100).toFixed(1)}%` },
      { label: "CBG", value: `${outputTpd.toFixed(2)} TPD`, basis: `${((outputTpd * 1000) / DENSITY).toFixed(0)} Nm³/day at ${DENSITY} kg/Nm³` },
      { label: "Digestate", value: `${digestateTpd.toFixed(0)} TPD`, basis: "Slurry minus biogas mass" },
      { label: "Solid FOM", value: `${fomTpd.toFixed(1)} TPD`, basis: "Screw-press and decanter cake, dried to 60% TS" },
      { label: "Liquid fertiliser", value: `${lfomTpd.toFixed(0)} TPD`, basis: `${lfomSellTpd.toFixed(0)} TPD remains after recycle` },
    ],
    land,
    capex,
    capexLakh,
    equipmentLakh,
    civilLakh,
    connectedKw: 2498 * Math.max(scaleOut, 0.2),
    dailyKwh: 32783 * Math.max(scaleOut, 0.2),
    rmLakh: capexLakh * 0.035,
    route,
    notes: [
      `Feed rate uses each feedstock's CBG yield in kg per tonne, over ${days} operating days.`,
      "Slurry is fresh feed plus recycled liquid and fresh water. Recycle is solved until the liquid-fertiliser return settles.",
      `Digester count is the VS working volume divided by the ${digesterM3.toFixed(0)} m³ digester, rounded up. HRT is installed volume divided by daily slurry.`,
      "Land is output TPD × 0.45 + 11 acres, rounded up to 0.1 acre.",
    ],
  };
}

export function defaultCbgKgPerT(id: FeedId) {
  const spec = CBG_FEED[id];
  if (!spec) return 0;
  return cbgKgPerT(spec, spec.ch4Share);
}
