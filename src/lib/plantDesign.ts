import { FEED_BY_ID, type FeedId } from "./feedCatalog";
import { machineById, plantYieldTPerT, type InventoryConfig } from "./plantInventory";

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
  notes: string[];
};

function n(v: number) {
  return Number.isFinite(v) ? v : 0;
}

function cylinder(volumeM3: number, heightOverDiameter: number) {
  const v = Math.max(volumeM3, 1);
  const diameterM = Math.cbrt((4 * v) / (Math.PI * heightOverDiameter));
  return { diameterM, heightM: diameterM * heightOverDiameter };
}

function unitsFor(need: number, rated: number) {
  if (need <= 0 || rated <= 0) return 0;
  return Math.max(1, Math.ceil(need / rated - 1e-9));
}

function pushMachine(
  list: SizedMachine[],
  inv: InventoryConfig,
  id: string,
  count: number,
  duty: string,
  costLakh?: number
) {
  if (count <= 0) return;
  const spec = machineById(inv, id);
  if (!spec) return;
  list.push({
    id,
    name: spec.name,
    section: spec.section,
    count,
    duty,
    ratedCapacity: spec.capacity,
    unit: spec.unit,
    motorKwEach: spec.motorKw,
    motorKwTotal: spec.motorKw * count,
    costLakh: costLakh ?? spec.costLakh * count,
    note: spec.note,
  });
}

function tankFootprint(diameterM: number, count: number, clearanceM: number) {
  const radius = diameterM / 2 + Math.max(clearanceM, 0);
  return Math.PI * radius * radius * Math.max(count, 0);
}

function withFootprint(
  tank: Omit<TankSize, "footprintM2">,
  clearanceM: number
): TankSize {
  return { ...tank, footprintM2: tankFootprint(tank.diameterM, tank.count, clearanceM) };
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

function sizeLand(opts: {
  product: ProductKind;
  inv: InventoryConfig;
  tanks: TankSize[];
  machines: SizedMachine[];
  feedTpd: number;
  outputTpd: number;
  fomTpd: number;
}): PlantDesign["land"] {
  const { inv, tanks, machines } = opts;
  const yardM3 = (opts.feedTpd * inv.rawStorageDays) / Math.max(inv.yardBulkDensity, 0.05);
  const yardM2 = yardM3 / Math.max(inv.yardStackHeightM, 1);
  const fomM2 =
    opts.product === "cbg"
      ? (opts.fomTpd * inv.fomStorageDays) / 0.55 / 2.5
      : 0;
  const vesselM2 = tanks
    .filter((t) => t.name !== "Raw-material store")
    .reduce((s, t) => s + t.footprintM2, 0);
  const vesselIds = new Set(["cbg-pretreat", "cbg-digester", "cbg-gasholder", "cbg-lfom", "pel-silo", "pel-finished"]);
  const machineM2 = machines
    .filter((m) => !vesselIds.has(m.id))
    .reduce((s, m) => s + m.count * inv.machinePadM2, 0);
  const lines: LandLine[] = [
    {
      section: "Feedstock yard",
      basis: `${inv.rawStorageDays} days of feed, stack ${inv.yardStackHeightM} m, bulk density ${inv.yardBulkDensity} t/m³`,
      areaM2: yardM2,
    },
    {
      section: "Tanks and vessels",
      basis: `Tank footprint plus ${inv.tankClearanceM} m clearance`,
      areaM2: vesselM2,
    },
    {
      section: "Machine pads and process sheds",
      basis: `${fmtPad(inv.machinePadM2)} m² per process machine. Tanks and stores are counted in the vessel area.`,
      areaM2: machineM2,
    },
  ];
  if (opts.product === "cbg") {
    lines.push({
      section: "FOM curing yard",
      basis: `${inv.fomStorageDays} days of solid digestate at 0.55 t/m³ and 2.5 m stack`,
      areaM2: fomM2,
    });
  }
  const builtM2 = lines.reduce((s, l) => s + l.areaM2, 0);
  const roadM2 = builtM2 * inv.roadPct;
  const greenM2 = (builtM2 + roadM2) * inv.greenPct;
  lines.push(
    { section: "Internal roads and circulation", basis: `${(inv.roadPct * 100).toFixed(0)}% of the built area`, areaM2: roadM2 },
    { section: "Green belt and setback", basis: `${(inv.greenPct * 100).toFixed(0)}% of built area plus roads`, areaM2: greenM2 }
  );
  const totalM2 = builtM2 + roadM2 + greenM2;
  return {
    lines,
    builtM2,
    roadM2,
    greenM2,
    totalM2,
    acres: totalM2 / 4046.86,
    hectares: totalM2 / 10000,
  };
}

function fmtPad(n: number) {
  return Number.isFinite(n) ? n.toFixed(0) : "0";
}

export function designPlant(opts: {
  product: ProductKind;
  mix: MixLine[];
  inv: InventoryConfig;
  /** Optional cap on finished output. */
  targetOutputTpd?: number | null;
}): PlantDesign {
  const { product, inv } = opts;
  const usable = opts.mix
    .map((line) => ({ ...line, def: FEED_BY_ID[line.id], useKtpa: Math.max(0, n(line.useKtpa)) }))
    .filter((line) => line.useKtpa > 0 && (product === "cbg" ? line.def.cbg : line.def.pellet));

  const days = product === "cbg" ? inv.cbgDays : inv.pelletDays;
  const hours = product === "cbg" ? 24 : product === "pellet" ? inv.pelletHours : inv.briquetteHours;

  let feedKtpa = usable.reduce((s, l) => s + l.useKtpa, 0);
  let scale = 1;
  const notes: string[] = [];

  if (product === "cbg") {
    const fullCbg =
      usable.reduce((s, l) => s + l.useKtpa * 1000 * plantYieldTPerT(inv, l.id), 0) / days;
    if (opts.targetOutputTpd && opts.targetOutputTpd > 0 && fullCbg > opts.targetOutputTpd) {
      scale = opts.targetOutputTpd / fullCbg;
    }
  } else {
    const targetMoist = product === "pellet" ? inv.pelletTargetMoisture : inv.briquetteTargetMoisture;
    const fullOut = usable.reduce((s, l) => {
      const dry = 1 - l.def.moisture;
      const yieldAtTarget = dry / (1 - targetMoist);
      return s + l.useKtpa * Math.min(l.def.pelletYield || yieldAtTarget, yieldAtTarget);
    }, 0);
    const fullTpd = (fullOut * 1000) / days;
    if (opts.targetOutputTpd && opts.targetOutputTpd > 0 && fullTpd > opts.targetOutputTpd) {
      scale = opts.targetOutputTpd / fullTpd;
    }
  }

  const scaled = usable.map((l) => ({ ...l, useKtpa: l.useKtpa * scale }));
  feedKtpa = scaled.reduce((s, l) => s + l.useKtpa, 0);
  const feedTpd = days > 0 ? (feedKtpa * 1000) / days : 0;
  const annualFeedT = feedKtpa * 1000;

  const mix = scaled.map((l) => ({
    id: l.id,
    label: l.def.label,
    useKtpa: l.useKtpa,
    share: feedKtpa > 0 ? l.useKtpa / feedKtpa : 0,
    tpd: days > 0 ? (l.useKtpa * 1000) / days : 0,
  }));

  const weightedMoisture =
    feedKtpa > 0 ? scaled.reduce((s, l) => s + l.useKtpa * l.def.moisture, 0) / feedKtpa : 0;
  const weightedTs = feedKtpa > 0 ? scaled.reduce((s, l) => s + l.useKtpa * l.def.ts, 0) / feedKtpa : 0;

  const machines: SizedMachine[] = [];
  const tanks: TankSize[] = [];

  if (product === "cbg") {
    const cbgTpd =
      days > 0
        ? scaled.reduce((s, l) => s + l.useKtpa * 1000 * plantYieldTPerT(inv, l.id), 0) / days
        : 0;
    const strawShare = scaled
      .filter((l) => l.def.form === "straw" || l.def.form === "stalk")
      .reduce((s, l) => s + l.useKtpa, 0) / (feedKtpa || 1);
    const wetShare = scaled
      .filter((l) => l.def.form === "wet" || l.def.form === "grass")
      .reduce((s, l) => s + l.useKtpa, 0) / (feedKtpa || 1);
    const route =
      strawShare >= 0.6 ? "Straw-led wet digestion" : wetShare >= 0.6 ? "Wet-feed digestion" : "Mixed-feed digestion";

    const hrt = strawShare >= 0.45 ? inv.hrtStrawDays : inv.hrtWetDays;
    const slurryM3Day = inv.digesterTs > 0 ? (feedTpd * weightedTs) / inv.digesterTs : 0;
    const workingM3 = slurryM3Day * hrt;
    const digesterRatedM3 = machineById(inv, "cbg-digester")?.capacity ?? inv.maxDigesterM3;
    const digesterLimitM3 = digesterRatedM3 > 1 ? digesterRatedM3 : inv.maxDigesterM3;
    const digesterCount = Math.max(1, Math.ceil(workingM3 / Math.max(digesterLimitM3, 500)));
    const eachDigester = workingM3 / digesterCount;
    const digShape = cylinder(eachDigester, 0.42);

    const pretreatM3 = Math.max(slurryM3Day * 0.5, 20);
    const pretreatShape = cylinder(pretreatM3, 0.6);

    const cbgNm3Day = inv.cbgDensity > 0 ? (cbgTpd * 1000) / inv.cbgDensity : 0;
    const rawNm3Day = inv.rawToCbgFactor > 0 ? cbgNm3Day / inv.rawToCbgFactor : 0;
    const holderM3 = (rawNm3Day / 24) * inv.gasStorageHours * 1.1;
    const holderShape = cylinder(holderM3, 0.35);
    const lfomM3 = slurryM3Day * 0.7 * 7;
    const lfomShape = cylinder(lfomM3, 0.5);

    const clear = inv.tankClearanceM;
    tanks.push(
      withFootprint({ name: "Pretreatment tank", section: "Slurry preparation", count: 1, volumeM3: pretreatM3, ...pretreatShape, note: "Half a day of slurry, with agitator" }, clear),
      withFootprint({
        name: "Digester",
        section: "Digestion",
        count: digesterCount,
        volumeM3: eachDigester,
        ...digShape,
        note: `Working volume. Gross volume ${(eachDigester / Math.max(inv.digesterFill, 0.5)).toFixed(0)} m³ at fill ${inv.digesterFill}. HRT ${hrt} days, slurry ${slurryM3Day.toFixed(0)} m³/day at ${(inv.digesterTs * 100).toFixed(0)}% TS`,
      }, clear),
      withFootprint({ name: "Gas holder", section: "Gas handling", count: 1, volumeM3: holderM3, ...holderShape, note: `${inv.gasStorageHours} h raw-gas storage, IS 9478 basis` }, clear),
      withFootprint({ name: "LFOM tank", section: "Digestate", count: 1, volumeM3: lfomM3, ...lfomShape, note: "7 days of liquid digestate" }, clear)
    );

    const feedTph = feedTpd / 24;
    if (strawShare > 0.15) {
      const shred = machineById(inv, "cbg-shredder");
      if (shred) pushMachine(machines, inv, "cbg-shredder", unitsFor(feedTph * strawShare, shred.capacity), `${(feedTph * strawShare).toFixed(2)} TPH straw`);
      const ext = machineById(inv, "cbg-extruder");
      if (ext) pushMachine(machines, inv, "cbg-extruder", unitsFor(feedTph * strawShare, ext.capacity), `${(feedTph * strawShare).toFixed(2)} TPH fibre`);
    }
    if (wetShare > 0.1) {
      const pulper = machineById(inv, "cbg-pulper");
      if (pulper) pushMachine(machines, inv, "cbg-pulper", unitsFor(feedTph * Math.max(wetShare, 0.2), pulper.capacity), `${(feedTph * wetShare).toFixed(2)} TPH wet feed`);
    }

    const pretreat = machineById(inv, "cbg-pretreat");
    if (pretreat) pushMachine(machines, inv, "cbg-pretreat", 1, `${pretreatM3.toFixed(0)} m³`, pretreat.costLakh * pretreatM3);
    const pump = machineById(inv, "cbg-pump");
    if (pump) pushMachine(machines, inv, "cbg-pump", 2, `${(slurryM3Day / 20).toFixed(1)} TPH slurry`);

    const dig = machineById(inv, "cbg-digester");
    if (dig) pushMachine(machines, inv, "cbg-digester", digesterCount, `${eachDigester.toFixed(0)} m³ each`, dig.costLakh * workingM3);

    const agit = machineById(inv, "cbg-agitator");
    if (agit) {
      const agitCount = digesterCount * Math.max(2, Math.ceil(eachDigester / Math.max(agit.capacity, 1)));
      pushMachine(machines, inv, "cbg-agitator", agitCount, `${eachDigester.toFixed(0)} m³ digester`);
    }

    const holder = machineById(inv, "cbg-gasholder");
    if (holder) pushMachine(machines, inv, "cbg-gasholder", 1, `${holderM3.toFixed(0)} m³`, holder.costLakh * holderM3);

    const rawNm3h = rawNm3Day / 24;
    const scrub = machineById(inv, "cbg-scrubber");
    if (scrub) pushMachine(machines, inv, "cbg-scrubber", unitsFor(rawNm3h, scrub.capacity), `${rawNm3h.toFixed(0)} Nm³/h raw gas`);
    const up = machineById(inv, "cbg-upgrading");
    if (up) pushMachine(machines, inv, "cbg-upgrading", unitsFor(rawNm3h, up.capacity), `${rawNm3h.toFixed(0)} Nm³/h raw gas`);
    const comp = machineById(inv, "cbg-compressor");
    const cbgNm3h = cbgNm3Day / 24;
    if (comp) pushMachine(machines, inv, "cbg-compressor", unitsFor(cbgNm3h, comp.capacity), `${cbgNm3h.toFixed(0)} Nm³/h CBG`);

    const sep = machineById(inv, "cbg-separator");
    if (sep) pushMachine(machines, inv, "cbg-separator", unitsFor(slurryM3Day / 20, sep.capacity), `${(slurryM3Day / 20).toFixed(1)} TPH slurry`);
    const lfom = machineById(inv, "cbg-lfom");
    if (lfom) pushMachine(machines, inv, "cbg-lfom", 1, `${lfomM3.toFixed(0)} m³`, lfom.costLakh * lfomM3);

    appendAddedMachines(machines, inv, product, feedTph, cbgTpd / 24);

    notes.push(`Plant feed uses the design yield of each feedstock, in tonnes of CBG per tonne of wet feed, over ${days} operating days.`);
    notes.push(`Digester working volume = daily slurry × HRT. HRT is ${inv.hrtStrawDays} days when straw and stalk are at least 45% of the mix, otherwise ${inv.hrtWetDays} days. Count is that volume divided by the rated working volume of one digester, rounded up.`);
    if (scale < 0.999) notes.push("Feed quantities were scaled down to the output cap.");

    const connectedKw = machines.reduce((s, m) => s + m.motorKwTotal, 0);
    const fomTpd = cbgTpd * inv.fomTPerTCbg;
    const waterTpd = Math.max(slurryM3Day - feedTpd, 0);
    return {
      product,
      route,
      outputTpd: cbgTpd,
      outputUnit: "TPD CBG",
      feedTpd,
      annualFeedT,
      annualOutputT: cbgTpd * days,
      operatingDays: days,
      hoursPerDay: hours,
      mix,
      weightedMoisture,
      weightedTs,
      tanks,
      machines,
      balance: [
        { label: "Feed intake", value: `${feedTpd.toFixed(1)} TPD`, basis: `${annualFeedT.toFixed(0)} t/year over ${days} days` },
        { label: "Mix solids", value: `${(weightedTs * 100).toFixed(1)}% TS`, basis: `Moisture ${(weightedMoisture * 100).toFixed(1)}%` },
        { label: "Dilution water", value: `${waterTpd.toFixed(1)} TPD`, basis: `Brings slurry to ${(inv.digesterTs * 100).toFixed(0)}% TS` },
        { label: "Slurry to digesters", value: `${slurryM3Day.toFixed(0)} m³/day`, basis: `Feed solids ÷ digester TS` },
        { label: "Retention time", value: `${hrt} days`, basis: strawShare >= 0.45 ? "Straw and stalk are at least 45% of the mix" : "Wet-feed retention" },
        { label: "Digester working volume", value: `${workingM3.toFixed(0)} m³`, basis: `Slurry × HRT ${hrt} days` },
        { label: "Digesters", value: `${digesterCount} × ${eachDigester.toFixed(0)} m³`, basis: `Digester size ${digesterLimitM3} m³ each` },
        { label: "Raw biogas", value: `${rawNm3Day.toFixed(0)} Nm³/day`, basis: `CBG volume ÷ ${inv.rawToCbgFactor} methane share` },
        { label: "CBG", value: `${cbgTpd.toFixed(2)} TPD`, basis: `${cbgNm3Day.toFixed(0)} Nm³/day at ${inv.cbgDensity} kg/Nm³` },
        { label: "Solid FOM", value: `${fomTpd.toFixed(1)} TPD`, basis: `${inv.fomTPerTCbg} t FOM per t CBG` },
      ],
      land: sizeLand({ product, inv, tanks, machines, feedTpd, outputTpd: cbgTpd, fomTpd }),
      connectedKw,
      runningKw: connectedKw * inv.loadFactor,
      notes,
    };
  }

  const targetMoist = product === "pellet" ? inv.pelletTargetMoisture : inv.briquetteTargetMoisture;
  const annualOutT = scaled.reduce((s, l) => {
    const dry = 1 - l.def.moisture;
    const yieldAtTarget = dry / Math.max(1 - targetMoist, 0.5);
    return s + l.useKtpa * 1000 * Math.min(l.def.pelletYield || yieldAtTarget, yieldAtTarget);
  }, 0);
  const outputTpd = days > 0 ? annualOutT / days : 0;
  const lineTph = hours > 0 ? outputTpd / hours : 0;
  const feedTph = hours > 0 ? feedTpd / hours : 0;
  const needsDryer = weightedMoisture > targetMoist + 0.01;
  const woodShare = scaled.filter((l) => l.def.form === "wood").reduce((s, l) => s + l.useKtpa, 0) / (feedKtpa || 1);
  const bulkyShare = scaled
    .filter((l) => l.def.form === "straw" || l.def.form === "stalk" || l.id === "bagasse")
    .reduce((s, l) => s + l.useKtpa, 0) / (feedKtpa || 1);

  const route =
    product === "briquette"
      ? needsDryer
        ? "Briquette line with drying"
        : "Briquette line, feed already near target moisture"
      : needsDryer
        ? "Pellet line with drying"
        : "Pellet line, feed already near target moisture";

  if (bulkyShare > 0.2) {
    const shred = machineById(inv, "pel-shredder");
    if (shred) pushMachine(machines, inv, "pel-shredder", unitsFor(feedTph * bulkyShare, shred.capacity), `${(feedTph * bulkyShare).toFixed(2)} TPH bulky feed`);
  }
  if (woodShare > 0.15 && scaled.some((l) => l.id === "sawdust" && l.def.moisture > 0.2)) {
    const saw = machineById(inv, "pel-sawdust");
    if (saw) pushMachine(machines, inv, "pel-sawdust", unitsFor(feedTph * woodShare, saw.capacity), `${(feedTph * woodShare).toFixed(2)} TPH wood`);
  }
  if (needsDryer) {
    const dryer = machineById(inv, "pel-dryer");
    if (dryer) pushMachine(machines, inv, "pel-dryer", unitsFor(feedTph, dryer.capacity), `${feedTph.toFixed(2)} TPH, moisture ${(weightedMoisture * 100).toFixed(0)}%`);
  }
  if (product === "pellet") {
    const hammer = machineById(inv, "pel-hammer");
    if (hammer) pushMachine(machines, inv, "pel-hammer", unitsFor(feedTph, hammer.capacity), `${feedTph.toFixed(2)} TPH`);
    const mill = machineById(inv, "pel-mill");
    if (mill) pushMachine(machines, inv, "pel-mill", unitsFor(lineTph, mill.capacity), `${lineTph.toFixed(2)} TPH pellets`);
    const cooler = machineById(inv, "pel-cooler");
    if (cooler) pushMachine(machines, inv, "pel-cooler", unitsFor(lineTph, cooler.capacity), `${lineTph.toFixed(2)} TPH`);
  } else {
    const crusher = machineById(inv, "briq-crusher");
    if (crusher) pushMachine(machines, inv, "briq-crusher", unitsFor(feedTph, crusher.capacity), `${feedTph.toFixed(2)} TPH`);
    const press = machineById(inv, "briq-press");
    if (press) pushMachine(machines, inv, "briq-press", unitsFor(lineTph, press.capacity), `${lineTph.toFixed(2)} TPH briquettes`);
  }
  const screen = machineById(inv, "pel-screen");
  if (screen) pushMachine(machines, inv, "pel-screen", unitsFor(lineTph, screen.capacity), `${lineTph.toFixed(2)} TPH`);
  const bag = machineById(inv, "pel-bag");
  if (bag) pushMachine(machines, inv, "pel-bag", unitsFor(lineTph, bag.capacity), `${lineTph.toFixed(2)} TPH`);

  const rawBulk = Math.max(inv.yardBulkDensity, 0.05);
  const finishedBulk = product === "pellet" ? 0.65 : 0.7;
  const rawM3 = (feedTpd * inv.rawStorageDays) / rawBulk;
  const finM3 = (outputTpd * inv.finishedStorageDays) / finishedBulk;
  const rawShape = cylinder(rawM3, 0.45);
  const finShape = cylinder(finM3, 0.4);
  tanks.push(
    withFootprint({ name: "Raw-material store", section: "Storage", count: 1, volumeM3: rawM3, ...rawShape, note: `${inv.rawStorageDays} days of feed at bulk density ${rawBulk} t/m³` }, inv.tankClearanceM),
    withFootprint({ name: "Finished store", section: "Storage", count: 1, volumeM3: finM3, ...finShape, note: `${inv.finishedStorageDays} days of product` }, inv.tankClearanceM)
  );
  const silo = machineById(inv, "pel-silo");
  if (silo) pushMachine(machines, inv, "pel-silo", 1, `${rawM3.toFixed(0)} m³`, silo.costLakh * rawM3);
  const godown = machineById(inv, "pel-finished");
  if (godown) pushMachine(machines, inv, "pel-finished", 1, `${finM3.toFixed(0)} m³`, godown.costLakh * finM3);
  appendAddedMachines(machines, inv, product, feedTph, lineTph);

  notes.push(
    `${product === "pellet" ? "Pellet" : "Briquette"} output uses moisture-corrected yield, ${days} days, and ${hours} hours per day.`
  );
  notes.push(`Dryer is included when mix moisture is above ${(targetMoist * 100).toFixed(0)}%.`);
  if (scale < 0.999) notes.push("Feed quantities were scaled down to the output cap.");

  const connectedKw = machines.reduce((s, m) => s + m.motorKwTotal, 0);
  return {
    product,
    route,
    outputTpd,
    outputUnit: product === "pellet" ? "TPD pellets" : "TPD briquettes",
    feedTpd,
    annualFeedT,
    annualOutputT: annualOutT,
    operatingDays: days,
    hoursPerDay: hours,
    mix,
    weightedMoisture,
    weightedTs,
    tanks,
    machines,
    balance: [
      { label: "Feed intake", value: `${feedTpd.toFixed(1)} TPD`, basis: `${annualFeedT.toFixed(0)} t/year over ${days} days` },
      { label: "Mix moisture", value: `${(weightedMoisture * 100).toFixed(1)}%`, basis: `Target ${(targetMoist * 100).toFixed(0)}%` },
      { label: "Line duty", value: `${lineTph.toFixed(2)} TPH`, basis: `${hours} hours per day` },
      { label: "Finished output", value: `${outputTpd.toFixed(2)} TPD`, basis: `${annualOutT.toFixed(0)} t/year` },
      { label: "Raw store", value: `${rawM3.toFixed(0)} m³`, basis: `${inv.rawStorageDays} days of feed` },
      { label: "Finished store", value: `${finM3.toFixed(0)} m³`, basis: `${inv.finishedStorageDays} days of product` },
    ],
    land: sizeLand({ product, inv, tanks, machines, feedTpd, outputTpd, fomTpd: 0 }),
    connectedKw,
    runningKw: connectedKw * inv.loadFactor,
    notes,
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
