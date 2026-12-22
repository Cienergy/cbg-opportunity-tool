import { useSyncExternalStore } from "react";
import { FEEDS, type FeedId } from "./feedCatalog";

export type MachineLine = "cbg" | "pellet" | "briquette" | "both";
export type MachineUnit = "TPH" | "m3" | "Nm3/h" | "kW";
export type MachineSizing = "builtin" | "feedTph" | "outputTph" | "fixed";

export type MachineSpec = {
  id: string;
  name: string;
  line: MachineLine;
  /** Rated throughput in the unit below. */
  capacity: number;
  unit: MachineUnit;
  motorKw: number;
  /** Indicative planning cost, INR lakh internally. The inventory page edits this in crores. */
  costLakh: number;
  note: string;
  section: string;
  /** Built-in machines are sized by the process model. Added machines use this rule. */
  sizing: MachineSizing;
  fixedCount: number;
};

export type InventoryConfig = {
  cbgDensity: number;
  cbgDays: number;
  pelletDays: number;
  pelletHours: number;
  briquetteHours: number;
  digesterTs: number;
  hrtStrawDays: number;
  hrtWetDays: number;
  digesterFill: number;
  maxDigesterM3: number;
  gasStorageHours: number;
  rawToCbgFactor: number;
  organicFraction: number;
  mswCollection: number;
  pelletTargetMoisture: number;
  briquetteTargetMoisture: number;
  rawStorageDays: number;
  finishedStorageDays: number;
  powerTariff: number;
  loadFactor: number;
  labourLakhPerYear: number;
  civilPct: number;
  cbgPricePerKg: number;
  pelletPricePerT: number;
  briquettePricePerT: number;
  fomPricePerT: number;
  fomTPerTCbg: number;
  lfomPricePerT: number;
  handlingLoss: number;
  priceCutoff: number;
  yardStackHeightM: number;
  yardBulkDensity: number;
  tankClearanceM: number;
  machinePadM2: number;
  fomStorageDays: number;
  roadPct: number;
  greenPct: number;
  pelletPrices: Partial<Record<FeedId, number>>;
  /** Plant design yield, tonnes of CBG per tonne of wet feed. */
  plantYields: Partial<Record<FeedId, number>>;
  machines: MachineSpec[];
};

const STORE_KEY = "canopy.inventory.v2";
const LEGACY_STORE_KEY = "canopy.inventory.v1";

const BUILTIN = { sizing: "builtin" as const, fixedCount: 1 };

export const DEFAULT_MACHINES: MachineSpec[] = [
  { id: "cbg-shredder", name: "Bale shredder / twin-shaft shredder", line: "cbg", capacity: 8, unit: "TPH", motorKw: 110, costLakh: 45, note: "Straw and stalk opening before digestion", section: "Feed reception", ...BUILTIN },
  { id: "cbg-extruder", name: "Bio-extruder", line: "cbg", capacity: 7, unit: "TPH", motorKw: 75, costLakh: 55, note: "Fibre opening for paddy, wheat, maize, cane trash", section: "Feed reception", ...BUILTIN },
  { id: "cbg-pulper", name: "Wet-feed pulper", line: "cbg", capacity: 10, unit: "TPH", motorKw: 45, costLakh: 28, note: "Press mud, organic MSW, Napier", section: "Feed reception", ...BUILTIN },
  { id: "cbg-pretreat", name: "Pretreatment / slurry tank", line: "cbg", capacity: 1, unit: "m3", motorKw: 15, costLakh: 0.35, note: "Cost is INR Cr per m³ of tank. Motor is the agitator.", section: "Slurry preparation", ...BUILTIN },
  { id: "cbg-digester", name: "CSTR digester", line: "cbg", capacity: 9408, unit: "m3", motorKw: 0, costLakh: 822, note: "Working volume of one standard digester, 33 m by 12.5 m with 1.5 m freeboard. Cost is the package for one vessel.", section: "Digestion", ...BUILTIN },
  { id: "cbg-agitator", name: "Digester agitator", line: "cbg", capacity: 1000, unit: "m3", motorKw: 18, costLakh: 12, note: "One agitator set per 1,000 m³, minimum 2 per digester", section: "Digestion", ...BUILTIN },
  { id: "cbg-gasholder", name: "Double-membrane gas holder", line: "cbg", capacity: 1, unit: "m3", motorKw: 0, costLakh: 0.08, note: "Cost is INR Cr per m³. Volume follows storage hours.", section: "Gas handling", ...BUILTIN },
  { id: "cbg-scrubber", name: "H2S scrubber and gas cleaning", line: "cbg", capacity: 500, unit: "Nm3/h", motorKw: 25, costLakh: 40, note: "Sized on raw biogas flow", section: "Gas handling", ...BUILTIN },
  { id: "cbg-upgrading", name: "Biogas upgrading (VPSA / membrane)", line: "cbg", capacity: 500, unit: "Nm3/h", motorKw: 90, costLakh: 180, note: "Sized on raw biogas flow", section: "Gas handling", ...BUILTIN },
  { id: "cbg-compressor", name: "CBG compressor to 250 bar", line: "cbg", capacity: 300, unit: "Nm3/h", motorKw: 75, costLakh: 95, note: "Sized on finished CBG flow", section: "Gas handling", ...BUILTIN },
  { id: "cbg-separator", name: "Digestate separator", line: "cbg", capacity: 15, unit: "TPH", motorKw: 22, costLakh: 32, note: "Splits slurry into FOM and LFOM", section: "Digestate", ...BUILTIN },
  { id: "cbg-lfom", name: "LFOM storage tank", line: "cbg", capacity: 1, unit: "m3", motorKw: 7.5, costLakh: 0.18, note: "Cost is INR Cr per m³. Holds 7 days of liquid digestate.", section: "Digestate", ...BUILTIN },
  { id: "cbg-pump", name: "Slurry feed pump", line: "cbg", capacity: 40, unit: "TPH", motorKw: 18, costLakh: 8, note: "Duty plus standby", section: "Slurry preparation", ...BUILTIN },
  { id: "pel-shredder", name: "Twin-shaft shredder", line: "both", capacity: 6, unit: "TPH", motorKw: 110, costLakh: 42, note: "Bales, stalks, bagasse", section: "Feed preparation", ...BUILTIN },
  { id: "pel-sawdust", name: "Sawdust maker", line: "both", capacity: 2, unit: "TPH", motorKw: 55, costLakh: 18, note: "Wood offcuts before the hammer mill", section: "Feed preparation", ...BUILTIN },
  { id: "pel-dryer", name: "Flash dryer", line: "both", capacity: 5, unit: "TPH", motorKw: 40, costLakh: 38, note: "Used when feed moisture is above the product target", section: "Feed preparation", ...BUILTIN },
  { id: "pel-hammer", name: "Hammer mill", line: "pellet", capacity: 3, unit: "TPH", motorKw: 110, costLakh: 28, note: "Grind to 3–6 mm for the pellet mill", section: "Pellet line", ...BUILTIN },
  { id: "briq-crusher", name: "Briquette crusher", line: "briquette", capacity: 3, unit: "TPH", motorKw: 55, costLakh: 16, note: "Coarser grind than pellets, about 8–12 mm", section: "Briquette line", ...BUILTIN },
  { id: "pel-mill", name: "Ring-die pellet mill", line: "pellet", capacity: 1.5, unit: "TPH", motorKw: 160, costLakh: 48, note: "Finished pellet output", section: "Pellet line", ...BUILTIN },
  { id: "briq-press", name: "Briquette press", line: "briquette", capacity: 1.5, unit: "TPH", motorKw: 68, costLakh: 22, note: "90 mm briquette, about 1.5–2 TPH class", section: "Briquette line", ...BUILTIN },
  { id: "pel-cooler", name: "Pellet cooler", line: "pellet", capacity: 3, unit: "TPH", motorKw: 12, costLakh: 14, note: "Cools pellets after the die", section: "Pellet line", ...BUILTIN },
  { id: "pel-screen", name: "Screener", line: "both", capacity: 4, unit: "TPH", motorKw: 5.5, costLakh: 6, note: "Fines return to the mill or press", section: "Finishing", ...BUILTIN },
  { id: "pel-bag", name: "Bagging line", line: "both", capacity: 3, unit: "TPH", motorKw: 4, costLakh: 8, note: "25–50 kg bags", section: "Finishing", ...BUILTIN },
  { id: "pel-silo", name: "Raw-material silo / covered yard", line: "both", capacity: 1, unit: "m3", motorKw: 0, costLakh: 0.04, note: "Cost is INR Cr per m³ of storage", section: "Storage", ...BUILTIN },
  { id: "pel-finished", name: "Finished-goods godown", line: "both", capacity: 1, unit: "m3", motorKw: 0, costLakh: 0.05, note: "Cost is INR Cr per m³ of storage", section: "Storage", ...BUILTIN },
];

export const DEFAULT_INVENTORY: InventoryConfig = {
  cbgDensity: 0.753,
  cbgDays: 340,
  pelletDays: 300,
  pelletHours: 20,
  briquetteHours: 16,
  digesterTs: 0.1,
  hrtStrawDays: 35,
  hrtWetDays: 28,
  digesterFill: 0.85,
  maxDigesterM3: 9408,
  gasStorageHours: 3,
  rawToCbgFactor: 0.55,
  organicFraction: 0.5,
  mswCollection: 0.7,
  pelletTargetMoisture: 0.12,
  briquetteTargetMoisture: 0.14,
  rawStorageDays: 15,
  finishedStorageDays: 7,
  powerTariff: 8.6,
  loadFactor: 0.75,
  labourLakhPerYear: 180,
  civilPct: 0.25,
  cbgPricePerKg: 104,
  pelletPricePerT: 9000,
  briquettePricePerT: 7500,
  fomPricePerT: 2000,
  fomTPerTCbg: 3.5,
  lfomPricePerT: 1000,
  handlingLoss: 0.1,
  priceCutoff: 4000,
  yardStackHeightM: 4,
  yardBulkDensity: 0.15,
  tankClearanceM: 5,
  machinePadM2: 36,
  fomStorageDays: 7,
  roadPct: 0.2,
  greenPct: 0.15,
  pelletPrices: { sawdust: 4500, bagasse: 2200, cotton: 2800, napier: 1800 },
  plantYields: Object.fromEntries(FEEDS.filter((feed) => feed.cbg).map((feed) => [feed.id, feed.plantCbgTPerT])),
  machines: DEFAULT_MACHINES,
};

const DEFAULT_BY_ID = Object.fromEntries(DEFAULT_MACHINES.map((m) => [m.id, m]));

function normalizeMachine(raw: Partial<MachineSpec>, fallback?: MachineSpec): MachineSpec | null {
  const id = (raw.id || fallback?.id || "").trim();
  if (!id) return null;
  const line = raw.line || fallback?.line || "cbg";
  const unit = raw.unit || fallback?.unit || "TPH";
  const sizing = raw.sizing || fallback?.sizing || "fixed";
  return {
    id,
    name: (raw.name || fallback?.name || "Machine").trim() || "Machine",
    line: line === "pellet" || line === "briquette" || line === "both" ? line : "cbg",
    capacity: Number.isFinite(Number(raw.capacity)) ? Number(raw.capacity) : fallback?.capacity ?? 1,
    unit: unit === "m3" || unit === "Nm3/h" || unit === "kW" ? unit : "TPH",
    motorKw: Number.isFinite(Number(raw.motorKw)) ? Number(raw.motorKw) : fallback?.motorKw ?? 0,
    costLakh: Number.isFinite(Number(raw.costLakh)) ? Number(raw.costLakh) : fallback?.costLakh ?? 0,
    note: (raw.note ?? fallback?.note ?? "").replaceAll("INR lakh", "INR Cr"),
    section: (raw.section || fallback?.section || "Added machines").trim() || "Added machines",
    sizing: sizing === "feedTph" || sizing === "outputTph" || sizing === "builtin" ? sizing : "fixed",
    fixedCount: Math.max(1, Number(raw.fixedCount ?? fallback?.fixedCount ?? 1) || 1),
  };
}

function mergeInventory(raw: Partial<InventoryConfig> | null): InventoryConfig {
  const saved = raw?.machines;
  const machines = Array.isArray(saved)
    ? saved
        .map((m) => normalizeMachine(m, DEFAULT_BY_ID[m.id]))
        .filter((m): m is MachineSpec => !!m)
    : DEFAULT_MACHINES.map((m) => ({ ...m }));
  const merged = {
    ...DEFAULT_INVENTORY,
    ...raw,
    pelletPrices: { ...DEFAULT_INVENTORY.pelletPrices, ...raw?.pelletPrices },
    plantYields: { ...DEFAULT_INVENTORY.plantYields, ...raw?.plantYields },
    machines,
  };
  return alignDigesterSize(merged);
}

/** Digester count follows the CSTR rated volume. A legacy capacity of 1 m³ means the max-volume setting. */
function alignDigesterSize(inv: InventoryConfig): InventoryConfig {
  const digester = inv.machines.find((machine) => machine.id === "cbg-digester");
  if (!digester) return inv;
  const size = digester.capacity > 1 ? digester.capacity : inv.maxDigesterM3;
  return {
    ...inv,
    maxDigesterM3: size,
    machines: inv.machines.map((machine) =>
      machine.id === "cbg-digester" ? { ...machine, capacity: size, unit: "m3" } : machine
    ),
  };
}

/** Carry custom machines forward and replace the previous plant defaults. */
function migrateLegacy(raw: Partial<InventoryConfig>): InventoryConfig {
  const next = mergeInventory(raw);
  const digester = next.machines.find((machine) => machine.id === "cbg-digester");
  const size = !digester || digester.capacity === 6000 || digester.capacity === 1 ? 9408 : digester.capacity;
  return alignDigesterSize({
    ...next,
    cbgDensity: raw.cbgDensity == null || raw.cbgDensity === 0.72 ? 0.753 : next.cbgDensity,
    cbgDays: raw.cbgDays == null || raw.cbgDays === 330 ? 340 : next.cbgDays,
    cbgPricePerKg: raw.cbgPricePerKg == null || raw.cbgPricePerKg === 46 ? 104 : next.cbgPricePerKg,
    fomPricePerT: raw.fomPricePerT == null || raw.fomPricePerT === 1500 ? 2000 : next.fomPricePerT,
    powerTariff: raw.powerTariff == null || raw.powerTariff === 8 ? 8.6 : next.powerTariff,
    labourLakhPerYear: raw.labourLakhPerYear == null || raw.labourLakhPerYear === 48 ? 180 : next.labourLakhPerYear,
    maxDigesterM3: size,
    plantYields: { ...DEFAULT_INVENTORY.plantYields },
    machines: next.machines.map((machine) =>
      machine.id === "cbg-digester" ? { ...machine, capacity: size, costLakh: machine.costLakh === 0.22 ? 822 : machine.costLakh } : machine
    ),
  });
}

function readStore(): InventoryConfig {
  try {
    const raw = localStorage.getItem(STORE_KEY) ?? localStorage.getItem(LEGACY_STORE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<InventoryConfig>) : null;
    if (parsed && !localStorage.getItem(STORE_KEY)) return migrateLegacy(parsed);
    return mergeInventory(parsed);
  } catch {
    return mergeInventory(null);
  }
}

let cache = typeof localStorage === "undefined" ? mergeInventory(null) : readStore();
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((fn) => fn());
}

export function getInventory() {
  return cache;
}

export function setInventory(next: InventoryConfig) {
  cache = mergeInventory(next);
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(cache));
  } catch {
    /* ignore quota */
  }
  emit();
}

export function resetInventory() {
  cache = mergeInventory(null);
  try {
    localStorage.removeItem(STORE_KEY);
  } catch {
    /* ignore */
  }
  emit();
}

export function useInventory() {
  const inventory = useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    getInventory,
    getInventory
  );
  return { inventory, setInventory, resetInventory };
}

export function machineById(inv: InventoryConfig, id: string) {
  return inv.machines.find((m) => m.id === id);
}

export function plantYieldTPerT(inv: InventoryConfig, id: FeedId) {
  const saved = inv.plantYields?.[id];
  if (saved != null && Number.isFinite(saved) && saved > 0) return saved;
  return FEEDS.find((feed) => feed.id === id)?.plantCbgTPerT ?? 0;
}

export function newMachineId() {
  return `custom-${Date.now().toString(36)}`;
}
