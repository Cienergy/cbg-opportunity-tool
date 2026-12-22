import { FEED_BY_ID, type FeedId } from "./feedCatalog";
import { designCbgCase } from "./plantCosting";
import { designSbfCase, type SbfEconomics } from "./pelletCosting";
import { plantYieldTPerT, type InventoryConfig } from "./plantInventory";

export type ProductKind = "cbg" | "pellet" | "briquette";

export type MixLine = {
  id: FeedId;
  useKtpa: number;
};

export type SizedMachine = {
  id: string;
  name: string;
  section: string;
  count: number;
  duty: string;
  ratedCapacity: number;
  unit: string;
  motorKwEach: number;
  motorKwTotal: number;
  costLakh: number;
  note: string;
};

export type TankSize = {
  name: string;
  section: string;
  count: number;
  volumeM3: number;
  diameterM: number;
  heightM: number;
  footprintM2: number;
  note: string;
};

export type BalanceLine = {
  label: string;
  value: string;
  basis: string;
};

export type LandLine = {
  section: string;
  basis: string;
  areaM2: number;
};

export type PlantDesign = {
  product: ProductKind;
  route: string;
  outputTpd: number;
  outputUnit: string;
  feedTpd: number;
  annualFeedT: number;
  annualOutputT: number;
  operatingDays: number;
  hoursPerDay: number;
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
  capexLines: { section: string; count: string; quantity: string; costLakh: number }[];
  capexLakh: number;
  equipmentLakh: number;
  civilLakh: number;
  fomTpd: number;
  lfomSellTpd: number;
  rmLakh: number;
  sbf?: SbfEconomics;
};

function n(v: number) {
  return Number.isFinite(v) ? v : 0;
}

function unitsFor(need: number, rated: number) {
  if (need <= 0 || rated <= 0) return 0;
  return Math.max(1, Math.ceil(need / rated - 1e-9));
}

function lineMatches(product: ProductKind, line: string) {
  if (line === "both") return product !== "cbg";
  return line === product;
}

function appendAddedMachines(
  machines: SizedMachine[],
  inv: InventoryConfig,
  product: ProductKind,
  feedTph: number,
  outputTph: number
) {
  const present = new Set(machines.map((m) => m.id));
  for (const spec of inv.machines) {
    if (spec.sizing === "builtin" || present.has(spec.id) || !lineMatches(product, spec.line)) continue;
    const dutyRate = spec.sizing === "outputTph" ? outputTph : feedTph;
    const count =
      spec.sizing === "fixed"
        ? Math.max(1, Math.round(spec.fixedCount || 1))
        : unitsFor(dutyRate, spec.capacity);
    if (count <= 0) continue;
    machines.push({
      id: spec.id,
      name: spec.name,
      section: spec.section || "Added machines",
      count,
      duty:
        spec.sizing === "fixed"
          ? `${count} installed`
          : `${dutyRate.toFixed(2)} ${spec.unit} duty`,
      ratedCapacity: spec.capacity,
      unit: spec.unit,
      motorKwEach: spec.motorKw,
      motorKwTotal: spec.motorKw * count,
      costLakh: spec.costLakh * count,
      note: spec.note,
    });
  }
}

export function designPlant(opts: {
  product: ProductKind;
  mix: MixLine[];
  inv: InventoryConfig;
  /** Optional cap on finished output. */
  targetOutputTpd?: number | null;
  stateCode?: string | null;
}): PlantDesign {
  const { product, inv } = opts;
  const usable = opts.mix
    .map((line) => ({ ...line, def: FEED_BY_ID[line.id], useKtpa: Math.max(0, n(line.useKtpa)) }))
    .filter((line) => line.useKtpa > 0 && (product === "cbg" ? line.def.cbg : line.def.pellet));

  const days = product === "cbg" ? inv.cbgDays : inv.pelletDays;
  const hours = product === "cbg" ? 24 : product === "pellet" ? inv.pelletHours : inv.briquetteHours;

  if (product === "cbg") {
    const sized = designCbgCase({
      mix: usable.map((line) => ({ id: line.id, useKtpa: line.useKtpa })),
      inv,
      targetOutputTpd: opts.targetOutputTpd,
      days,
    });
    if (sized) {
      const caseNotes = [...sized.notes];
      const fullCbg = usable.reduce((s, l) => s + l.useKtpa * 1000 * plantYieldTPerT(inv, l.id), 0) / days;
      if (opts.targetOutputTpd && sized.outputTpd + 0.05 < fullCbg) {
        caseNotes.push("Feed quantities were scaled down to the output cap.");
      }
      const machines = [...sized.machines];
      appendAddedMachines(machines, inv, product, sized.feedTpd / 24, sized.outputTpd / 24);
      return {
        product,
        route: sized.route,
        outputTpd: sized.outputTpd,
        outputUnit: "TPD CBG",
        feedTpd: sized.feedTpd,
        annualFeedT: sized.feedTpd * days,
        annualOutputT: sized.outputTpd * days,
        operatingDays: days,
        hoursPerDay: 24,
        mix: sized.mix.map((line) => ({
          id: line.id,
          label: line.label,
          useKtpa: line.useKtpa,
          share: line.share,
          tpd: line.tpd,
        })),
        weightedMoisture: sized.weightedMoisture,
        weightedTs: sized.weightedTs,
        tanks: sized.tanks,
        machines,
        balance: sized.balance,
        land: sized.land,
        connectedKw: sized.connectedKw,
        runningKw: sized.dailyKwh / 24,
        dailyKwh: sized.dailyKwh,
        notes: caseNotes,
        capexLines: sized.capex,
        capexLakh: sized.capexLakh,
        equipmentLakh: sized.equipmentLakh,
        civilLakh: sized.civilLakh,
        fomTpd: sized.fomTpd,
        lfomSellTpd: sized.lfomSellTpd,
        rmLakh: sized.rmLakh,
      };
    }
    return {
      product,
      route: "No digestion feed",
      outputTpd: 0,
      outputUnit: "TPD CBG",
      feedTpd: 0,
      annualFeedT: 0,
      annualOutputT: 0,
      operatingDays: days,
      hoursPerDay: 24,
      mix: [],
      weightedMoisture: 0,
      weightedTs: 0,
      tanks: [],
      machines: [],
      balance: [],
      land: { lines: [], builtM2: 0, roadM2: 0, greenM2: 0, totalM2: 0, acres: 0, hectares: 0 },
      connectedKw: 0,
      runningKw: 0,
      dailyKwh: 0,
      notes: ["Select at least one digestion feed."],
      capexLines: [],
      capexLakh: 0,
      equipmentLakh: 0,
      civilLakh: 0,
      fomTpd: 0,
      lfomSellTpd: 0,
      rmLakh: 0,
    };
  }

  const sized = designSbfCase({
    product,
    mix: usable.map((line) => ({ id: line.id, useKtpa: line.useKtpa })),
    inv,
    targetOutputTpd: opts.targetOutputTpd,
    days,
    hours,
    stateCode: opts.stateCode,
  });
  if (!sized) {
    return {
      product,
      route: "No solid-biofuel feed",
      outputTpd: 0,
      outputUnit: product === "pellet" ? "TPD pellets" : "TPD briquettes",
      feedTpd: 0,
      annualFeedT: 0,
      annualOutputT: 0,
      operatingDays: days,
      hoursPerDay: hours,
      mix: [],
      weightedMoisture: 0,
      weightedTs: 0,
      tanks: [],
      machines: [],
      balance: [],
      land: { lines: [], builtM2: 0, roadM2: 0, greenM2: 0, totalM2: 0, acres: 0, hectares: 0 },
      connectedKw: 0,
      runningKw: 0,
      dailyKwh: 0,
      notes: ["Select at least one pellet or briquette feed."],
      capexLines: [],
      capexLakh: 0,
      equipmentLakh: 0,
      civilLakh: 0,
      fomTpd: 0,
      lfomSellTpd: 0,
      rmLakh: 0,
    };
  }
  const machines = [...sized.machines];
  appendAddedMachines(machines, inv, product, sized.feedTpd / hours, sized.outputTpd / hours);
  return {
    product,
    route: sized.route,
    outputTpd: sized.outputTpd,
    outputUnit: product === "pellet" ? "TPD pellets" : "TPD briquettes",
    feedTpd: sized.feedTpd,
    annualFeedT: sized.annualFeedT,
    annualOutputT: sized.annualOutputT,
    operatingDays: days,
    hoursPerDay: hours,
    mix: sized.mix,
    weightedMoisture: sized.weightedMoisture,
    weightedTs: sized.weightedTs,
    tanks: sized.tanks,
    machines,
    balance: sized.balance,
    land: sized.land,
    connectedKw: sized.connectedKw,
    runningKw: sized.runningKw,
    dailyKwh: sized.dailyKwh,
    notes: sized.notes,
    capexLines: sized.capex,
    capexLakh: sized.capexLakh,
    equipmentLakh: sized.equipmentLakh,
    civilLakh: sized.civilLakh,
    fomTpd: 0,
    lfomSellTpd: 0,
    rmLakh: sized.rmLakh,
    sbf: sized.economics,
  };
}

/** Default use: every suitable feed with surplus, capped later by the output target. */
export function defaultMix(
  pool: { id: FeedId; availableKtpa: number }[],
  product: ProductKind
): MixLine[] {
  return pool
    .filter((p) => p.availableKtpa > 0 && (product === "cbg" ? FEED_BY_ID[p.id].cbg : FEED_BY_ID[p.id].pellet))
    .map((p) => ({ id: p.id, useKtpa: p.availableKtpa }));
}
