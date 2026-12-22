import { FEED_BY_ID, type FeedId } from "./feedCatalog";
import { machineById, type InventoryConfig } from "./plantInventory";

export type ProductKind = "cbg" | "pellet" | "briquette";

export type MixLine = {
  id: FeedId;
  useKtpa: number;
};

export type SizedMachine = {
  id: string;
  name: string;
  count: number;
  duty: string;
  motorKwEach: number;
  motorKwTotal: number;
  costLakh: number;
  note: string;
};

export type TankSize = {
  name: string;
  count: number;
  volumeM3: number;
  diameterM: number;
  heightM: number;
  note: string;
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
  list.push({
    id,
    name: spec.name,
    count,
    duty,
    motorKwEach: spec.motorKw,
    motorKwTotal: spec.motorKw * count,
    costLakh: costLakh ?? spec.costLakh * count,
    note: spec.note,
  });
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
      usable.reduce((s, l) => s + l.useKtpa * l.def.cbgNm3PerT, 0) * inv.cbgDensity / days;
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
        ? (scaled.reduce((s, l) => s + l.useKtpa * l.def.cbgNm3PerT, 0) * inv.cbgDensity) / days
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
    const workingM3 = (slurryM3Day * hrt) / Math.max(inv.digesterFill, 0.5);
    const digesterCount = Math.max(1, Math.ceil(workingM3 / Math.max(inv.maxDigesterM3, 500)));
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

    tanks.push(
      { name: "Pretreatment tank", count: 1, volumeM3: pretreatM3, ...pretreatShape, note: "Half a day of slurry, with agitator" },
      {
        name: "Digester",
        count: digesterCount,
        volumeM3: eachDigester,
        ...digShape,
        note: `Working volume. HRT ${hrt} days, slurry ${slurryM3Day.toFixed(0)} m³/day at ${(inv.digesterTs * 100).toFixed(0)}% TS`,
      },
      { name: "Gas holder", count: 1, volumeM3: holderM3, ...holderShape, note: `${inv.gasStorageHours} h raw-gas storage, IS 9478 basis` },
      { name: "LFOM tank", count: 1, volumeM3: lfomM3, ...lfomShape, note: "7 days of liquid digestate" }
    );

    const feedTph = feedTpd / 24;
    if (strawShare > 0.15) {
      const shred = machineById(inv, "cbg-shredder");
      pushMachine(machines, inv, "cbg-shredder", unitsFor(feedTph * strawShare, shred.capacity), `${(feedTph * strawShare).toFixed(2)} TPH straw`);
      const ext = machineById(inv, "cbg-extruder");
      pushMachine(machines, inv, "cbg-extruder", unitsFor(feedTph * strawShare, ext.capacity), `${(feedTph * strawShare).toFixed(2)} TPH fibre`);
    }
    if (wetShare > 0.1) {
      const pulper = machineById(inv, "cbg-pulper");
      pushMachine(machines, inv, "cbg-pulper", unitsFor(feedTph * Math.max(wetShare, 0.2), pulper.capacity), `${(feedTph * wetShare).toFixed(2)} TPH wet feed`);
    }

    const pretreat = machineById(inv, "cbg-pretreat");
    pushMachine(machines, inv, "cbg-pretreat", 1, `${pretreatM3.toFixed(0)} m³`, pretreat.costLakh * pretreatM3);

    const dig = machineById(inv, "cbg-digester");
    pushMachine(machines, inv, "cbg-digester", digesterCount, `${eachDigester.toFixed(0)} m³ each`, dig.costLakh * workingM3);

    const agit = machineById(inv, "cbg-agitator");
    const agitCount = digesterCount * Math.max(2, Math.ceil(eachDigester / Math.max(agit.capacity, 1)));
    pushMachine(machines, inv, "cbg-agitator", agitCount, `${eachDigester.toFixed(0)} m³ digester`);

    const holder = machineById(inv, "cbg-gasholder");
    pushMachine(machines, inv, "cbg-gasholder", 1, `${holderM3.toFixed(0)} m³`, holder.costLakh * holderM3);

    const rawNm3h = rawNm3Day / 24;
    const scrub = machineById(inv, "cbg-scrubber");
    pushMachine(machines, inv, "cbg-scrubber", unitsFor(rawNm3h, scrub.capacity), `${rawNm3h.toFixed(0)} Nm³/h raw gas`);
    const up = machineById(inv, "cbg-upgrading");
    pushMachine(machines, inv, "cbg-upgrading", unitsFor(rawNm3h, up.capacity), `${rawNm3h.toFixed(0)} Nm³/h raw gas`);
    const comp = machineById(inv, "cbg-compressor");
    const cbgNm3h = cbgNm3Day / 24;
    pushMachine(machines, inv, "cbg-compressor", unitsFor(cbgNm3h, comp.capacity), `${cbgNm3h.toFixed(0)} Nm³/h CBG`);

    const sep = machineById(inv, "cbg-separator");
    pushMachine(machines, inv, "cbg-separator", unitsFor(slurryM3Day / 20, sep.capacity), `${(slurryM3Day / 20).toFixed(1)} TPH slurry`);
    const lfom = machineById(inv, "cbg-lfom");
    pushMachine(machines, inv, "cbg-lfom", 1, `${lfomM3.toFixed(0)} m³`, lfom.costLakh * lfomM3);
    pushMachine(machines, inv, "cbg-pump", 2, `${(slurryM3Day / 20).toFixed(1)} TPH slurry`);

    notes.push(`CBG yield uses the shortlist Nm³/t row, density ${inv.cbgDensity} kg/Nm³, and ${days} operating days.`);
    notes.push(`Digester volume = daily slurry × HRT ÷ fill factor. HRT is ${inv.hrtStrawDays} days when straw and stalk are at least 45% of the mix, otherwise ${inv.hrtWetDays} days.`);
    if (scale < 0.999) notes.push("Feed quantities were scaled down to the output cap.");

    const connectedKw = machines.reduce((s, m) => s + m.motorKwTotal, 0);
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
    pushMachine(machines, inv, "pel-shredder", unitsFor(feedTph * bulkyShare, shred.capacity), `${(feedTph * bulkyShare).toFixed(2)} TPH bulky feed`);
  }
  if (woodShare > 0.15 && scaled.some((l) => l.id === "sawdust" && l.def.moisture > 0.2)) {
    const saw = machineById(inv, "pel-sawdust");
    pushMachine(machines, inv, "pel-sawdust", unitsFor(feedTph * woodShare, saw.capacity), `${(feedTph * woodShare).toFixed(2)} TPH wood`);
  }
  if (needsDryer) {
    const dryer = machineById(inv, "pel-dryer");
    pushMachine(machines, inv, "pel-dryer", unitsFor(feedTph, dryer.capacity), `${feedTph.toFixed(2)} TPH, moisture ${(weightedMoisture * 100).toFixed(0)}%`);
  }
  if (product === "pellet") {
    const hammer = machineById(inv, "pel-hammer");
    pushMachine(machines, inv, "pel-hammer", unitsFor(feedTph, hammer.capacity), `${feedTph.toFixed(2)} TPH`);
    const mill = machineById(inv, "pel-mill");
    pushMachine(machines, inv, "pel-mill", unitsFor(lineTph, mill.capacity), `${lineTph.toFixed(2)} TPH pellets`);
    const cooler = machineById(inv, "pel-cooler");
    pushMachine(machines, inv, "pel-cooler", unitsFor(lineTph, cooler.capacity), `${lineTph.toFixed(2)} TPH`);
  } else {
    const crusher = machineById(inv, "briq-crusher");
    pushMachine(machines, inv, "briq-crusher", unitsFor(feedTph, crusher.capacity), `${feedTph.toFixed(2)} TPH`);
    const press = machineById(inv, "briq-press");
    pushMachine(machines, inv, "briq-press", unitsFor(lineTph, press.capacity), `${lineTph.toFixed(2)} TPH briquettes`);
  }
  const screen = machineById(inv, "pel-screen");
  pushMachine(machines, inv, "pel-screen", unitsFor(lineTph, screen.capacity), `${lineTph.toFixed(2)} TPH`);
  const bag = machineById(inv, "pel-bag");
  pushMachine(machines, inv, "pel-bag", unitsFor(lineTph, bag.capacity), `${lineTph.toFixed(2)} TPH`);

  const rawBulk = 0.15;
  const finishedBulk = product === "pellet" ? 0.65 : 0.7;
  const rawM3 = (feedTpd * inv.rawStorageDays) / rawBulk;
  const finM3 = (outputTpd * inv.finishedStorageDays) / finishedBulk;
  const rawShape = cylinder(rawM3, 0.45);
  const finShape = cylinder(finM3, 0.4);
  tanks.push(
    { name: "Raw-material store", count: 1, volumeM3: rawM3, ...rawShape, note: `${inv.rawStorageDays} days of feed at bulk density ${rawBulk} t/m³` },
    { name: "Finished store", count: 1, volumeM3: finM3, ...finShape, note: `${inv.finishedStorageDays} days of product` }
  );
  const silo = machineById(inv, "pel-silo");
  pushMachine(machines, inv, "pel-silo", 1, `${rawM3.toFixed(0)} m³`, silo.costLakh * rawM3);
  const godown = machineById(inv, "pel-finished");
  pushMachine(machines, inv, "pel-finished", 1, `${finM3.toFixed(0)} m³`, godown.costLakh * finM3);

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
